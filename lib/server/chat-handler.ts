import "server-only";
import { randomUUID } from "node:crypto";
import {
  APICallError,
  convertToModelMessages,
  streamText,
  type LanguageModel,
  type ModelMessage,
  type ProviderMetadata,
  type UIMessage,
} from "ai";
import type { ManualStore, RateLimiter } from "../core/ports";
import type { Retriever } from "../core/retriever";
import type { Config, Message } from "../core/types";
import { ChatRequestSchema } from "../core/schemas";
import { MAX_HISTORY_MESSAGES, MAX_QUESTION_CHARS } from "../core/limits";
import { isModelName, providerOfModel, type LlmProviderId } from "../core/providers";
import { getGame } from "../core/catalog";
import { PARTIAL_MANUAL_NOTE, formatManualBlock, lastUserQuestion } from "../core/context";
import { buildSystemPrompt, type AnswerStyle } from "../core/prompt";
import { GameNotFoundError, ManualInvalidError } from "../core/errors";
import { cacheableSystemMessage, generationProviderOptions } from "../llm/provider";
import { AnswerRefusedError, friendlyErrorMessage } from "../llm/errors";
import { friendlyErrorKey, friendlyErrors, type FriendlyErrorSet } from "../llm/friendly-errors";
import { usageMetrics } from "../llm/usage";
import { answerCostUsd, promptTokens } from "../core/pricing";
import type { GenerationRecord } from "./llm-telemetry";

/** Chat dependencies: injected by the route (production) or by the tests (fakes + model mock). */
export interface ChatDeps {
  store: ManualStore;
  retriever: Retriever;
  /** Creates the model with this request's key and model (F10 · bring your own key). */
  modelFor: (apiKey: string, model: string) => LanguageModel;
  /** Server key, used only when no key comes in the header. Absent on deploy. */
  serverApiKey?: string;
  llm: Config["llm"];
  /**
   * Per-IP limit for questions whose embeddings the server pays (RAG, Phase R). Absent = no
   * limit (full-manual mode spends nothing of the server's).
   */
  embeddingLimiter?: RateLimiter;
  /** Answer style of this conversation (Phase X, experiment 001). Default: control. */
  answerStyle?: AnswerStyle;
  /** Clock in ms for the answer latency (Phase M). Default: Date.now. */
  now?: () => number;
  /**
   * Trace of each model call (Phase O): one record per answer, success or provider error. Absent =
   * no traces. Its failures are swallowed: the answer never depends on the telemetry.
   */
  recordGeneration?: (record: GenerationRecord) => void | Promise<void>;
}

/**
 * Measurements of one answer, sent to the browser in the metadata of the stream's "finish"
 * (Phase M). The browser forwards them to the analytics as answer_received: numbers measured here,
 * never by the page. No text of the conversation, the manual or the key.
 */
export interface AnswerMetrics {
  model: string;
  provider: LlmProviderId;
  latencyMs: number;
  /** The whole prompt, cached or not (Phase R: compares the retrieval modes). */
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  /** true = the prefix (system + manual) came from the cache; null = the provider didn't say. */
  cacheHit: boolean | null;
  /** Whole manual or RAG chunks (the retrieval_mode flag, Phase R). */
  retrievalMode: "full_context" | "rag";
  /** Answer style of experiment 001 (the answer_style flag, Phase X). */
  answerStyle: AnswerStyle;
}

/**
 * Header in which the browser sends the user's key (any provider: the model name says which one).
 * Never in the body or the URL.
 */
export const API_KEY_HEADER = "x-llm-key";

/** Visible ASCII characters, no spaces, up to 256: rejects line breaks and pasted junk. */
const KEY_FORMAT = /^[\x21-\x7E]{1,256}$/;

type KeyResult =
  | { ok: true; key: string; own: boolean }
  | { ok: false; code: "missing_key" | "invalid_key" };

function resolveApiKey(header: string | null | undefined, serverKey: string | undefined): KeyResult {
  const trimmed = header?.trim();
  if (trimmed) {
    // A malformed key never falls back to the server's: the user needs to know they got it wrong.
    return KEY_FORMAT.test(trimmed)
      ? { ok: true, key: trimmed, own: true }
      : { ok: false, code: "invalid_key" };
  }
  return serverKey ? { ok: true, key: serverKey, own: false } : { ok: false, code: "missing_key" };
}

type ModelResult =
  | { ok: true; model: string }
  | { ok: false; code: "invalid_model" | "model_needs_own_key"; error: string };

/**
 * With their own key, the user pays: any Claude, Gemini or GPT model (Phase P). With the server
 * key (local mode), only the default, so nobody spends the owner's account on a pricier model.
 */
function resolveModel(
  requested: unknown,
  defaultModel: string,
  ownKey: boolean,
  errors: FriendlyErrorSet,
): ModelResult {
  if (requested === undefined) return { ok: true, model: defaultModel };
  const model = typeof requested === "string" ? requested.trim() : "";
  if (!isModelName(model)) {
    return { ok: false, code: "invalid_model", error: errors.invalidModel };
  }
  if (!ownKey && model !== defaultModel) {
    return { ok: false, code: "model_needs_own_key", error: errors.modelNeedsOwnKey };
  }
  return { ok: true, model };
}

function textOf(m: UIMessage): string {
  return m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
}

/**
 * The last MAX_HISTORY_MESSAGES messages, starting at a user message
 * (a conversation sent to the model starts with the user).
 */
function recentHistory(messages: UIMessage[]): UIMessage[] {
  const window = messages.slice(-MAX_HISTORY_MESSAGES);
  const firstUser = window.findIndex((m) => m.role === "user");
  return firstUser > 0 ? window.slice(firstUser) : window;
}

/** Replaces the key with "[chave]" in any text that goes to the log. */
function redact(text: string, key: string): string {
  return text.split(key).join("[chave]");
}

/** Version of the error that may go to the log: only name, status and message, without the key. */
function loggableError(error: unknown, key: string): string {
  if (error instanceof Error) {
    const status = (error as { statusCode?: unknown }).statusCode;
    const parts = [error.name, status === undefined ? "" : `status ${String(status)}`, error.message];
    return redact(parts.filter(Boolean).join(" · "), key);
  }
  return redact(String(error), key);
}

/**
 * POST /api/chat logic without Next: body already parsed from JSON → Response.
 *   1. validate input (Zod)        → 400
 *   2. resolve the game (catalog)  → 404
 *   3. Retriever.getContext        → manual chunks (ManualInvalidError → 500)
 *   4. build the messages:
 *        [system] SYSTEM_PROMPT            (static)
 *        [system] <manual>…</manual>       ← cache breakpoint
 *        [user/assistant…] history         (volatile, after the breakpoint)
 *   5. streamText → stream to useChat; provider errors become a friendly message
 */
export async function handleChat(
  deps: ChatDeps,
  body: unknown,
  apiKeyHeader?: string | null,
  clientIp?: string | null,
): Promise<Response> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  // Site language, only for our error messages (Phase L). Read before validation so even the
  // first errors come in it; unknown → pt-BR. It never reaches the model: the bot answers in the
  // question's language and the system prompt stays the same (cache).
  const locale = typeof body === "object" && body !== null && "locale" in body ? body.locale : undefined;
  // Provider of the requested model (Phase P), also read early: the key and credit messages name
  // it. No model or an unknown name → the server's provider.
  const requestedModel = typeof body === "object" && body !== null && "model" in body ? body.model : undefined;
  const provider: LlmProviderId =
    (typeof requestedModel === "string" ? providerOfModel(requestedModel.trim()) : undefined) ?? deps.llm.provider;
  const errors = friendlyErrors(locale, provider);

  // 0. Key: before anything else. Without a key nothing runs and the model is never created.
  const auth = resolveApiKey(apiKeyHeader, deps.serverApiKey);
  if (!auth.ok) {
    const error = auth.code === "missing_key" ? errors.missingKey : errors.invalidKey;
    return Response.json({ code: auth.code, error }, { status: 401 });
  }
  const apiKey = auth.key;

  // 1. Validation at the edge
  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { error: "Requisição inválida", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const { gameId } = parsed.data;

  // 1b. Chosen model (F10)
  const chosen = resolveModel(parsed.data.model, deps.llm.model, auth.own, errors);
  if (!chosen.ok) {
    return Response.json({ code: chosen.code, error: chosen.error }, { status: 400 });
  }
  const modelId = chosen.model;
  // Zod validated the envelope; the detailed format of the parts is the AI SDK's job.
  const allMessages = parsed.data.messages as unknown as UIMessage[];

  // 1c. Per-request limits. Every user message is checked, not just the last one:
  //     the history comes from the client and can be forged. Answers have no cap.
  if (allMessages.some((m) => m.role === "user" && textOf(m).length > MAX_QUESTION_CHARS)) {
    return Response.json(
      { code: "question_too_long", error: errors.questionTooLong },
      { status: 400 },
    );
  }
  const uiMessages = recentHistory(allMessages);

  try {
    // 1d. Per-IP limit (Phase R): after the cheap checks, so invalid requests don't spend the
    //     quota; before the retriever, so nothing over the limit reaches the embeddings.
    if (deps.embeddingLimiter) {
      const limit = await deps.embeddingLimiter.hit(clientIp || "unknown");
      if (!limit.allowed) {
        return Response.json(
          { code: "too_many_questions", error: errors.tooManyQuestions },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
        );
      }
    }

    // 2. Does the game exist?
    const game = await getGame(deps.store, gameId);
    if (!game) throw new GameNotFoundError(gameId);

    // 3. Context. Full-context mode ignores the question and returns the whole manual; RAG searches with it.
    const question = lastUserQuestion(uiMessages.map(toDomainMessage));
    const chunks = await deps.retriever.getContext(question, gameId);

    // 4. Messages. ORDER matters for the cache: the provider caches the prefix
    //    tools → system → messages up to the breakpoint. Everything stable comes first;
    //    the history (which changes every turn) comes after.
    //    A game's 1st request: cache write (~1.25× the manual's input); the following ones, within
    //    the TTL (~5 min, renewed on every hit): cache read (~0.1×).
    //    RAG (Phase R): the chunks change on every question, so the manual block is not a
    //    stable prefix. The breakpoint moves to the system prompt and the block stays uncached.
    const stableManual = deps.retriever.stablePerGame !== false;
    const systemPrompt = buildSystemPrompt(deps.answerStyle);
    const manualBlock = formatManualBlock(game, chunks);
    const messages: ModelMessage[] = [
      stableManual ? { role: "system", content: systemPrompt } : cacheableSystemMessage(systemPrompt, provider),
      stableManual ? cacheableSystemMessage(manualBlock, provider) : { role: "system", content: manualBlock },
      ...(stableManual ? [] : [{ role: "system" as const, content: PARTIAL_MANUAL_NOTE }]),
      ...convertToModelMessages(uiMessages),
    ];

    // 5. Streaming generation
    const traceId = randomUUID();
    const retrievalMode = stableManual ? "full_context" : "rag";
    const answerStyle = deps.answerStyle ?? "control";
    const trace = (fields: Omit<GenerationRecord, "traceId" | "gameId" | "model" | "provider" | "latencyMs" | "retrievalMode" | "answerStyle" | "chunkIds">) =>
      safeRecord(deps.recordGeneration, {
        traceId,
        gameId,
        model: modelId,
        provider,
        latencyMs: Math.max(0, Math.round(now() - startedAt)),
        retrievalMode,
        answerStyle,
        chunkIds: chunks.map((c) => c.id),
        ...fields,
      });
    const result = streamText({
      model: deps.modelFor(apiKey, modelId),
      messages,
      maxOutputTokens: deps.llm.maxOutputTokens,
      providerOptions: generationProviderOptions({ provider, effort: deps.llm.effort }),
      // F9: a refusal ends the stream "normally" with finishReason content-filter, leaving an empty
      // or cut answer. An error part right before the step's end turns it into a friendly error.
      experimental_transform: () =>
        new TransformStream({
          transform(part, controller) {
            if (part.type === "finish-step" && part.finishReason === "content-filter") {
              controller.enqueue({ type: "error", error: new AnswerRefusedError() });
            }
            controller.enqueue(part);
          },
        }),
      onFinish: ({ usage, providerMetadata, finishReason }) => {
        // Confirms the prefix (system + manual) is being reused: from the
        // 2nd question on the same game (within the TTL), cacheReadTokens should be > 0.
        // If it stays 0, something in the prefix is changing (see lib/core/prompt.ts).
        // Never log conversation or manual content.
        console.info("[api/chat] uso", {
          gameId,
          model: modelId,
          ...usageMetrics(usage, providerMetadata),
        });
        const m = usageMetrics(usage, providerMetadata);
        trace({
          ...m,
          costUsd: answerCostUsd(modelId, { ...m, reasoningTokens: usage.reasoningTokens ?? null }),
          finishReason,
          error: finishReason === "content-filter" ? { kind: "refused", httpStatus: null } : null,
        });
      },
      onError: ({ error }) => {
        // TODO: structured logger (no conversation content in production).
        // The provider error may echo the key: only the cleaned version goes to the log.
        console.error("[api/chat] erro no stream", loggableError(error, apiKey));
        // The refusal has its trace in onFinish, with the tokens it spent.
        if (error instanceof AnswerRefusedError) return;
        // Only the kind of the friendly message and the HTTP status: never the provider's text,
        // which may echo the key.
        trace({
          inputTokens: null,
          outputTokens: null,
          cacheReadTokens: null,
          cacheWriteTokens: null,
          costUsd: null,
          finishReason: null,
          error: {
            kind: friendlyErrorKey(friendlyErrorMessage(error, "pt-BR", provider)) ?? "unknown",
            httpStatus: APICallError.isInstance(error) ? (error.statusCode ?? null) : null,
          },
        });
      },
    });

    // Provider errors arrive INSIDE the stream (the HTTP status was already 200):
    // useChat only gets the friendly message in `errorText`.
    // Only the cache WRITE is outside the usage (Anthropic's provider metadata, on finish-step).
    let lastStepMetadata: ProviderMetadata | undefined;
    return result.toUIMessageStreamResponse({
      onError: (error) => friendlyErrorMessage(error, locale, provider),
      // Called for every part; only the final "finish" carries metrics.
      messageMetadata: ({ part }): AnswerMetrics | undefined => {
        if (part.type === "finish-step") lastStepMetadata = part.providerMetadata;
        if (part.type !== "finish") return undefined;
        const m = usageMetrics(part.totalUsage, lastStepMetadata);
        return {
          model: modelId,
          provider,
          latencyMs: Math.max(0, Math.round(now() - startedAt)),
          inputTokens: promptTokens(provider, m),
          outputTokens: m.outputTokens,
          costUsd: answerCostUsd(modelId, { ...m, reasoningTokens: part.totalUsage.reasoningTokens ?? null }),
          cacheHit: m.cacheReadTokens === null ? null : m.cacheReadTokens > 0,
          retrievalMode,
          answerStyle,
        };
      },
    });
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

/** Calls the recorder without ever letting it throw or reject into the answer. */
function safeRecord(record: ChatDeps["recordGeneration"], r: GenerationRecord): void {
  if (!record) return;
  try {
    void Promise.resolve(record(r)).catch(() => {});
  } catch {
    // A lost trace is fine; a broken answer is not.
  }
}

/** Format of the anonymous session id (a UUID from the browser; anything similar is accepted). */
const SESSION_ID = /^[A-Za-z0-9-]{16,64}$/;

/**
 * Anonymous session id from a /api/chat body (Phase X), or null if missing or odd. The route uses
 * it for the feature flag, so a conversation keeps its variant; null falls back to the IP.
 */
export function chatSessionId(body: unknown): string | null {
  if (typeof body !== "object" || body === null) return null;
  const id = (body as { sessionId?: unknown }).sessionId;
  return typeof id === "string" && SESSION_ID.test(id) ? id : null;
}

/**
 * Text of the last user message in a /api/chat body, or "" if the body is invalid. The route uses it
 * to pick the retrieval mode before handleChat (Phase R); handleChat still validates everything.
 */
export function chatQuestion(body: unknown): string {
  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) return "";
  return lastUserQuestion((parsed.data.messages as UIMessage[]).map(toDomainMessage));
}

function toDomainMessage(m: UIMessage): Message {
  return { role: m.role === "assistant" ? "assistant" : "user", content: textOf(m) };
}
