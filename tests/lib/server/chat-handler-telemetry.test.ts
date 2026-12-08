import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import type { GenerationRecord } from "@/lib/server/llm-telemetry";
import type { Config, GameMeta } from "@/lib/core/types";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// Phase O: every answer the model produces (or fails to) leaves one GenerationRecord for the
// traces. Numbers and ids only; a failing recorder never breaks the answer.

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
const LLM: Config["llm"] = { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 1234 };
const USER_KEY = "sk-ant-usuario-1111";

const okModel = () =>
  new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: "Vence quem tiver mais pontos." },
          { type: "text-end", id: "t1" },
          {
            type: "finish",
            finishReason: "stop",
            usage: { inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: 2300 },
            providerMetadata: { anthropic: { cacheCreationInputTokens: 0 } },
          },
        ],
      }),
    }),
  });

const failingModel = (error: unknown) =>
  new MockLanguageModelV2({
    doStream: async () => {
      throw error;
    },
  });

function setup(model: MockLanguageModelV2, recordGeneration?: ChatDeps["recordGeneration"]) {
  const s = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais.\n" } });
  let t = 1000;
  const records: GenerationRecord[] = [];
  const deps: ChatDeps = {
    store: s,
    retriever: new FullTextRetriever(s),
    llm: LLM,
    serverApiKey: "sk-ant-servidor-0000",
    modelFor: () => model,
    now: () => (t += 700),
    recordGeneration: recordGeneration ?? ((r) => void records.push(r)),
  };
  return { deps, records };
}

const body = (text = "Como vence?") => ({ gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text }] }] });
const flush = () => new Promise((r) => setTimeout(r, 20));

describe("handleChat · trace de cada resposta (Fase O)", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("resposta certa → um registro com números, modo, variante e ids dos trechos", async () => {
    const { deps, records } = setup(okModel());
    await (await handleChat(deps, body())).text();
    await flush();
    expect(records).toHaveLength(1);
    expect(records[0]).toEqual({
      traceId: expect.stringMatching(/^[0-9a-f-]{36}$/),
      gameId: "azul",
      model: "claude-haiku-5-5",
      provider: "anthropic",
      latencyMs: expect.any(Number),
      inputTokens: 30,
      outputTokens: 8,
      cacheReadTokens: 2300,
      cacheWriteTokens: 0,
      costUsd: expect.closeTo(30 / 1e6, 12),
      finishReason: "stop",
      retrievalMode: "full_context",
      answerStyle: "control",
      chunkIds: ["azul#full"],
      error: null,
    });
  });

  it("cada resposta tem o próprio traceId", async () => {
    const { deps, records } = setup(okModel());
    await (await handleChat(deps, body())).text();
    await (await handleChat({ ...deps, modelFor: () => okModel() }, body())).text();
    await flush();
    expect(records).toHaveLength(2);
    expect(records[0]!.traceId).not.toBe(records[1]!.traceId);
  });

  it("erro do provedor que ecoa a chave → registro com o tipo e o status, sem a chave", async () => {
    const error = new APICallError({
      message: `invalid x-api-key: ${USER_KEY}`,
      url: "https://api.example/v1/messages",
      requestBodyValues: { apiKey: USER_KEY },
      statusCode: 401,
      responseBody: `{"error":"bad key ${USER_KEY}"}`,
      isRetryable: false,
    });
    const { deps, records } = setup(failingModel(error));
    await (await handleChat(deps, body(), USER_KEY)).text();
    await flush();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ error: { kind: "keyRejected", httpStatus: 401 }, outputTokens: null, finishReason: null });
    expect(JSON.stringify(records)).not.toContain(USER_KEY);
  });

  it("pedido inválido (400) não chega ao modelo e não vira trace", async () => {
    const { deps, records } = setup(okModel());
    await (await handleChat(deps, { gameId: "azul", messages: [] })).text();
    await flush();
    expect(records).toEqual([]);
  });

  it("gravador que falha não quebra a resposta", async () => {
    const { deps } = setup(okModel(), () => {
      throw new Error("posthog fora");
    });
    const raw = await (await handleChat(deps, body())).text();
    expect(raw).toContain("Vence quem tiver mais pontos.");
  });
});
