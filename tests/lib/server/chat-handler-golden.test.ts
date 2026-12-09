import { describe, expect, it } from "vitest";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import type { Retriever } from "@/lib/core/retriever";
import type { Config, ContextChunk, GameId, GameMeta, LlmProviderId } from "@/lib/core/types";
import { MemoryManualStore } from "../../helpers/memory-manual-store";
import { flush, textModel } from "../../helpers/chat";
import { GOLDEN_SYSTEM_PROMPT } from "./chat-handler-golden.fixture";

// GOLDEN (characterization) TEST of everything handleChat hands to the model: the prompt (roles,
// content, per-message providerOptions with the cache breakpoint) and the call options
// (generation providerOptions, maxOutputTokens), for both retrieval modes × the 3 providers.
//
// IF THIS TEST HAS TO CHANGE, THE TEXT SENT TO THE MODEL CHANGED. The Anthropic prompt cache depends
// on the system prompt and the manual block being identical byte for byte, and answer quality
// depends on the prompt. A change requires paid evals (npm run eval, RETRIEVAL_MODE full_context
// and rag) and the user's approval. Never update the expected values without both.
//
// Every expected value is written literally here (or in chat-handler-golden.fixture.ts), never
// computed from production code nor stored in an auto-updated snapshot: `vitest -u` must not be
// able to "fix" it. toEqual ignores options left undefined (temperature, tools…); any of them
// getting a value fails the test. The game, manual and chunks are fixed test data, not from manuais/*.

const GAME: GameMeta = {
  id: "azul",
  name: 'Azul & "Amigos"',
  manualVersion: "2ª ed.",
  language: "pt-BR",
};

const MANUAL =
  "# Azul\n\n" +
  "## Glossário de símbolos\n- [PV]: hexágono amarelo; ponto de vitória (p. 1).\n\n" +
  "## 1. Objetivo (p. 2)\nVence quem tiver mais [PV].\n";

/** RAG chunks returned by the fake retriever: fixed, with attributes that need escaping. */
const RAG_CHUNKS: ContextChunk[] = [
  { id: "azul#glossario", gameId: "azul", text: "- [PV]: hexágono amarelo; ponto de vitória (p. 1).", source: "Glossário de símbolos" },
  { id: "azul#sec-1", gameId: "azul", text: "Vence quem tiver mais [PV].", source: 'Seção 1 – "Objetivo" & fim (p. 2)', score: 0.9 },
];

/** Fake RAG retriever (the port): per-question chunks, so the manual block is not a stable prefix. */
class FixedChunksRetriever implements Retriever {
  readonly stablePerGame = false;
  async getContext(_question: string, _gameId: GameId) {
    return RAG_CHUNKS;
  }
}

/** One earlier turn plus the new question: also freezes how the history reaches the model. */
const BODY = {
  gameId: "azul",
  messages: [
    { id: "u1", role: "user", parts: [{ type: "text", text: "Quantas rodadas?" }] },
    { id: "a1", role: "assistant", parts: [{ type: "text", text: "Até alguém completar uma linha. (Fonte: 1. Objetivo, p. 2)" }] },
    { id: "u2", role: "user", parts: [{ type: "text", text: "Como vence?" }] },
  ],
};

const DEFAULT_MODEL: Record<LlmProviderId, string> = {
  anthropic: "claude-haiku-5-5",
  google: "gemini-3.5-flash-lite",
  openai: "gpt-6-luna",
};

type Mode = "full_context" | "rag";

/** Runs one request with the server key and returns the call options the model received. */
async function captureModelCall(mode: Mode, provider: LlmProviderId, effort: Config["llm"]["effort"]) {
  const store = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(GAME), "clean.md": MANUAL } });
  const model = textModel();
  const deps: ChatDeps = {
    store,
    retriever: mode === "full_context" ? new FullTextRetriever(store) : new FixedChunksRetriever(),
    llm: { provider, model: DEFAULT_MODEL[provider], maxOutputTokens: 1234, ...(effort ? { effort } : {}) },
    serverApiKey: "sk-servidor-0000",
    modelFor: () => model,
  };
  const res = await handleChat(deps, BODY, null, "203.0.113.7");
  expect(res.status).toBe(200);
  await res.text();
  await flush();
  expect(model.doStreamCalls).toHaveLength(1);
  // The abort signal is plumbing, not model input.
  const { abortSignal: _abortSignal, ...callOptions } = model.doStreamCalls[0]!;
  return callOptions;
}

// ---- Expected values (literal) ---------------------------------------------------------------

const FULL_MANUAL_BLOCK =
  '<manual jogo="Azul &amp; &quot;Amigos&quot;" versao="2ª ed." idioma="pt-BR">\n' +
  '<trecho origem="Manual completo">\n' +
  "# Azul\n\n" +
  "## Glossário de símbolos\n- [PV]: hexágono amarelo; ponto de vitória (p. 1).\n\n" +
  "## 1. Objetivo (p. 2)\nVence quem tiver mais [PV].\n" +
  "\n</trecho>\n" +
  "</manual>";

const RAG_MANUAL_BLOCK =
  '<manual jogo="Azul &amp; &quot;Amigos&quot;" versao="2ª ed." idioma="pt-BR">\n' +
  '<trecho origem="Glossário de símbolos">\n' +
  "- [PV]: hexágono amarelo; ponto de vitória (p. 1).\n" +
  "</trecho>\n" +
  '<trecho origem="Seção 1 – &quot;Objetivo&quot; &amp; fim (p. 2)">\n' +
  "Vence quem tiver mais [PV].\n" +
  "</trecho>\n" +
  "</manual>";

const PARTIAL_MANUAL_NOTE_TEXT =
  "As partes do manual acima foram escolhidas para esta pergunta. Responda como quem conhece o " +
  "manual: nunca diga à pessoa que recebeu trechos, partes, um contexto ou resultados de uma busca. " +
  'Isso vale também na explicação que vem depois da frase de "não encontrado": fale do manual ' +
  '("o manual não traz…"), nunca do que você recebeu.';

const HISTORY = [
  { role: "user", content: [{ type: "text", text: "Quantas rodadas?" }] },
  { role: "assistant", content: [{ type: "text", text: "Até alguém completar uma linha. (Fonte: 1. Objetivo, p. 2)" }] },
  { role: "user", content: [{ type: "text", text: "Como vence?" }] },
];

/** Anthropic's explicit cache breakpoint; Google and OpenAI cache the prefix implicitly. */
const ANTHROPIC_BREAKPOINT = { anthropic: { cacheControl: { type: "ephemeral" } } };

const CASES: Array<{ mode: Mode; provider: LlmProviderId; expected: Record<string, unknown> }> = [
  // full_context: system prompt, then the whole manual WITH the breakpoint (stable prefix).
  {
    mode: "full_context",
    provider: "anthropic",
    expected: {
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT },
        { role: "system", content: FULL_MANUAL_BLOCK, providerOptions: ANTHROPIC_BREAKPOINT },
        ...HISTORY,
      ],
      providerOptions: { anthropic: { effort: "xhigh" } },
      includeRawChunks: false,
    },
  },
  {
    mode: "full_context",
    provider: "google",
    expected: {
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT },
        { role: "system", content: FULL_MANUAL_BLOCK },
        ...HISTORY,
      ],
      providerOptions: { google: { thinkingConfig: { thinkingLevel: "high" } } },
      includeRawChunks: false,
    },
  },
  {
    mode: "full_context",
    provider: "openai",
    expected: {
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT },
        { role: "system", content: FULL_MANUAL_BLOCK },
        ...HISTORY,
      ],
      providerOptions: { openai: { reasoningEffort: "xhigh" } },
      includeRawChunks: false,
    },
  },
  // rag: the breakpoint moves to the system prompt; chunks uncached, then the partial-manual note.
  {
    mode: "rag",
    provider: "anthropic",
    expected: {
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT, providerOptions: ANTHROPIC_BREAKPOINT },
        { role: "system", content: RAG_MANUAL_BLOCK },
        { role: "system", content: PARTIAL_MANUAL_NOTE_TEXT },
        ...HISTORY,
      ],
      providerOptions: { anthropic: { effort: "xhigh" } },
      includeRawChunks: false,
    },
  },
  {
    mode: "rag",
    provider: "google",
    expected: {
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT },
        { role: "system", content: RAG_MANUAL_BLOCK },
        { role: "system", content: PARTIAL_MANUAL_NOTE_TEXT },
        ...HISTORY,
      ],
      providerOptions: { google: { thinkingConfig: { thinkingLevel: "high" } } },
      includeRawChunks: false,
    },
  },
  {
    mode: "rag",
    provider: "openai",
    expected: {
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT },
        { role: "system", content: RAG_MANUAL_BLOCK },
        { role: "system", content: PARTIAL_MANUAL_NOTE_TEXT },
        ...HISTORY,
      ],
      providerOptions: { openai: { reasoningEffort: "xhigh" } },
      includeRawChunks: false,
    },
  },
];

describe("handleChat · teste dourado do que vai para o modelo (não atualizar sem evals)", () => {
  it.each(CASES)("$mode × $provider: prompt e opções idênticos ao valor congelado", async ({ mode, provider, expected }) => {
    expect(await captureModelCall(mode, provider, "xhigh")).toEqual(expected);
  });

  it("sem effort configurado (padrão do deploy sem LLM_EFFORT): nenhum providerOptions de geração", async () => {
    expect(await captureModelCall("full_context", "anthropic", undefined)).toEqual({
      maxOutputTokens: 1234,
      prompt: [
        { role: "system", content: GOLDEN_SYSTEM_PROMPT },
        { role: "system", content: FULL_MANUAL_BLOCK, providerOptions: ANTHROPIC_BREAKPOINT },
        ...HISTORY,
      ],
      providerOptions: undefined,
      includeRawChunks: false,
    });
  });
});
