import "server-only";
import {
  convertToModelMessages,
  streamText,
  type LanguageModel,
  type ModelMessage,
  type UIMessage,
} from "ai";
import type { ManualStore } from "../core/ports";
import type { Retriever } from "../core/retriever";
import type { Config, Message } from "../core/types";
import { ChatRequestSchema } from "../core/schemas";
import { getGame } from "../core/catalog";
import { formatManualBlock, lastUserQuestion } from "../core/context";
import { buildSystemPrompt } from "../core/prompt";
import { GameNotFoundError, ManualInvalidError } from "../core/errors";
import { cacheableSystemMessage, generationProviderOptions } from "../llm/provider";
import { FRIENDLY_ERRORS, friendlyErrorMessage } from "../llm/errors";
import { usageMetrics } from "../llm/usage";

/** Dependências do chat: injetadas pela rota (produção) ou pelos testes (fakes + mock do modelo). */
export interface ChatDeps {
  store: ManualStore;
  retriever: Retriever;
  /** Cria o modelo com a chave e o modelo desta requisição (F10 · traga sua chave). */
  modelFor: (apiKey: string, model: string) => LanguageModel;
  /** Chave do servidor, usada só quando não vem chave no header. Ausente no deploy. */
  serverApiKey?: string;
  llm: Config["llm"];
}

/** Header em que o navegador manda a chave da pessoa. Nunca no corpo nem na URL. */
export const API_KEY_HEADER = "x-anthropic-key";

/** Caracteres visíveis do ASCII, sem espaço, até 256: barra quebra de linha e lixo colado. */
const KEY_FORMAT = /^[\x21-\x7E]{1,256}$/;

type KeyResult =
  | { ok: true; key: string; own: boolean }
  | { ok: false; code: "missing_key" | "invalid_key" };

function resolveApiKey(header: string | null | undefined, serverKey: string | undefined): KeyResult {
  const trimmed = header?.trim();
  if (trimmed) {
    // Chave malformada nunca cai na do servidor: a pessoa precisa saber que errou.
    return KEY_FORMAT.test(trimmed)
      ? { ok: true, key: trimmed, own: true }
      : { ok: false, code: "invalid_key" };
  }
  return serverKey ? { ok: true, key: serverKey, own: false } : { ok: false, code: "missing_key" };
}

/** Nome de modelo Claude: "claude-" + minúsculas, dígitos, ponto e hífen. Barra lixo e outro provedor. */
const MODEL_FORMAT = /^claude-[a-z0-9][a-z0-9.-]{0,63}$/;

type ModelResult =
  | { ok: true; model: string }
  | { ok: false; code: "invalid_model" | "model_needs_own_key"; error: string };

/**
 * Com a própria chave, a pessoa paga: qualquer modelo Claude. Com a chave do servidor
 * (modo local), só o padrão, para ninguém gastar a conta do dono com um modelo mais caro.
 */
function resolveModel(requested: unknown, defaultModel: string, ownKey: boolean): ModelResult {
  if (requested === undefined) return { ok: true, model: defaultModel };
  const model = typeof requested === "string" ? requested.trim() : "";
  if (!MODEL_FORMAT.test(model)) {
    return { ok: false, code: "invalid_model", error: FRIENDLY_ERRORS.invalidModel };
  }
  if (!ownKey && model !== defaultModel) {
    return { ok: false, code: "model_needs_own_key", error: FRIENDLY_ERRORS.modelNeedsOwnKey };
  }
  return { ok: true, model };
}

/** Troca a chave por "[chave]" em qualquer texto que vá para o log. */
function redact(text: string, key: string): string {
  return text.split(key).join("[chave]");
}

/** Versão do erro que pode ir para o log: só nome, status e mensagem, sem a chave. */
function loggableError(error: unknown, key: string): string {
  if (error instanceof Error) {
    const status = (error as { statusCode?: unknown }).statusCode;
    const parts = [error.name, status === undefined ? "" : `status ${String(status)}`, error.message];
    return redact(parts.filter(Boolean).join(" · "), key);
  }
  return redact(String(error), key);
}

/**
 * Lógica do POST /api/chat sem Next: body já parseado de JSON → Response.
 *   1. valida input (Zod)          → 400
 *   2. resolve o jogo (catálogo)   → 404
 *   3. Retriever.getContext        → chunks do manual (ManualInvalidError → 500)
 *   4. monta mensagens:
 *        [system] SYSTEM_PROMPT            (estático)
 *        [system] <manual>…</manual>       ← breakpoint de cache
 *        [user/assistant…] histórico       (volátil, depois do breakpoint)
 *   5. streamText → stream para o useChat; erros do provedor viram mensagem amigável
 */
export async function handleChat(
  deps: ChatDeps,
  body: unknown,
  apiKeyHeader?: string | null,
): Promise<Response> {
  // 0. Chave: antes de tudo. Sem chave, nada roda e o modelo nunca é criado.
  const auth = resolveApiKey(apiKeyHeader, deps.serverApiKey);
  if (!auth.ok) {
    const error = auth.code === "missing_key" ? FRIENDLY_ERRORS.missingKey : FRIENDLY_ERRORS.invalidKey;
    return Response.json({ code: auth.code, error }, { status: 401 });
  }
  const apiKey = auth.key;

  // 1. Validação na borda
  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Requisição inválida", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { gameId } = parsed.data;

  // 1b. Modelo escolhido (F10)
  const chosen = resolveModel(parsed.data.model, deps.llm.model, auth.own);
  if (!chosen.ok) {
    return Response.json({ code: chosen.code, error: chosen.error }, { status: 400 });
  }
  const modelId = chosen.model;
  // O Zod validou o envelope; o formato fino das parts é responsabilidade do AI SDK.
  const uiMessages = parsed.data.messages as unknown as UIMessage[];

  try {
    // 2. Jogo existe?
    const game = await getGame(deps.store, gameId);
    if (!game) throw new GameNotFoundError(gameId);

    // 3. Contexto. No MVP (FullTextRetriever) a pergunta é ignorada e vem o manual inteiro.
    const question = lastUserQuestion(uiMessages.map(toDomainMessage));
    const chunks = await deps.retriever.getContext(question, gameId);

    // 4. Mensagens. A ORDEM importa para o cache: o provedor cacheia o prefixo
    //    tools → system → messages até o breakpoint. Tudo que é estável vem antes;
    //    o histórico (que muda a cada turno) vem depois.
    //    1º request do jogo: cache write (~1,25× o input do manual); seguintes, dentro
    //    do TTL (~5 min, renovado a cada hit): cache read (~0,1×).
    const messages: ModelMessage[] = [
      { role: "system", content: buildSystemPrompt() },
      cacheableSystemMessage(formatManualBlock(game, chunks), deps.llm.provider),
      ...convertToModelMessages(uiMessages),
    ];
    // NOTA RAG (v2): com VectorRetriever os chunks mudam a cada pergunta, então
    // o bloco do manual deixa de ser estável. Nesse caso, mover o breakpoint para
    // o SYSTEM_PROMPT e injetar os chunks junto da última pergunta do usuário.

    // 5. Geração em streaming
    const result = streamText({
      model: deps.modelFor(apiKey, modelId),
      messages,
      maxOutputTokens: deps.llm.maxOutputTokens,
      providerOptions: generationProviderOptions(deps.llm),
      onFinish: ({ usage, providerMetadata }) => {
        // Confirma que o prefixo (system + manual) está sendo reaproveitado: a partir da
        // 2ª pergunta do mesmo jogo (dentro do TTL), cacheReadTokens deve ser > 0.
        // Se ficar 0, algo no prefixo está variando (ver lib/core/prompt.ts).
        // Nunca logar conteúdo da conversa ou do manual.
        console.info("[api/chat] uso", {
          gameId,
          model: modelId,
          ...usageMetrics(usage, providerMetadata),
        });
      },
      onError: ({ error }) => {
        // TODO: logger estruturado (sem conteúdo da conversa em produção).
        // O erro do provedor pode repetir a chave: só vai para o log a versão limpa.
        console.error("[api/chat] erro no stream", loggableError(error, apiKey));
      },
    });

    // Erros do provedor chegam DENTRO do stream (o status HTTP já foi 200):
    // o useChat recebe só a mensagem amigável em `errorText`.
    return result.toUIMessageStreamResponse({ onError: friendlyErrorMessage });
  } catch (err) {
    if (err instanceof GameNotFoundError) {
      return Response.json({ error: err.message }, { status: 404 });
    }
    if (err instanceof ManualInvalidError) {
      console.error("[api/chat] manual inválido", loggableError(err, apiKey));
      return Response.json({ error: "Manual indisponível" }, { status: 500 });
    }
    console.error("[api/chat] erro", loggableError(err, apiKey));
    return Response.json({ error: "Erro interno" }, { status: 500 });
  }
}

/** UIMessage (AI SDK) → Message (domínio): concatena as parts de texto. */
function toDomainMessage(m: UIMessage): Message {
  const content = m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
  return { role: m.role === "assistant" ? "assistant" : "user", content };
}
