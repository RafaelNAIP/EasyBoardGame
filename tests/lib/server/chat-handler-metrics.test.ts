import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import type { Config, GameMeta } from "@/lib/core/types";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// Phase M: the server measures each answer (latency, tokens, cost, cache) and sends it to the
// browser in the message metadata of the stream's "finish". The browser only forwards these
// numbers to the analytics (answer_received): they come from the server, not from the page.

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
const AZUL_MANUAL = "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais [PV].\n";
const LLM: Config["llm"] = { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 1234 };
const USER_KEY = "sk-ant-usuario-1111";

type Usage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  cachedInputTokens?: number;
  reasoningTokens?: number;
};

function model(usage: Usage, providerMetadata?: Record<string, Record<string, number>>) {
  return new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: "Vence quem tiver mais pontos (Fonte: 1. Objetivo, p. 2)" },
          { type: "text-end", id: "t1" },
          { type: "finish", finishReason: "stop", usage, ...(providerMetadata ? { providerMetadata } : {}) },
        ],
      }),
    }),
  });
}

function deps(m: MockLanguageModelV2, now?: () => number): ChatDeps {
  const s = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": AZUL_MANUAL } });
  return {
    store: s,
    retriever: new FullTextRetriever(s),
    llm: LLM,
    serverApiKey: "sk-ant-servidor-0000",
    modelFor: () => m,
    ...(now ? { now } : {}),
  };
}

function body(extra: Record<string, unknown> = {}) {
  return { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }], ...extra };
}

async function sseChunks(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split("\n")
    .filter((l) => l.startsWith("data: ") && l !== "data: [DONE]")
    .map((l) => JSON.parse(l.slice("data: ".length)) as Record<string, unknown>);
}

async function finishMetadata(res: Response) {
  const chunks = await sseChunks(res);
  const finish = chunks.filter((c) => c.type === "finish");
  expect(finish).toHaveLength(1);
  return finish[0]!.messageMetadata;
}

/** Clock: 1st call (request start) = 1000 ms; every later call (finish) = 2830 ms. */
function clock() {
  return vi.fn<() => number>().mockReturnValueOnce(1000).mockReturnValue(2830);
}

describe("handleChat · métricas da resposta (Fase M)", () => {
  let infoSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
  });

  it("manda no finish: modelo, provedor, latência, tokens de saída, custo e cache", async () => {
    const m = model({ inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: 2300 }, {
      anthropic: { cacheCreationInputTokens: 0 },
    });
    const meta = await finishMetadata(await handleChat(deps(m, clock()), body()));
    expect(meta).toEqual({
      model: "claude-haiku-5-5",
      provider: "anthropic",
      latencyMs: 1830,
      // Phase R: the whole prompt, 30 uncached + 2300 from the cache.
      inputTokens: 2330,
      outputTokens: 8,
      // Haiku: (30 × 0.1 + 2300 × 0.01 + 8 × 0.5) / 1e6
      costUsd: expect.closeTo(30 / 1e6, 12),
      cacheHit: true,
      retrievalMode: "full_context",
      // Phase X (approved by the user on 2026-12-08): the answer style of experiment 001.
      answerStyle: "control",
    });
  });

  it("1ª pergunta do jogo: a escrita no cache entra no custo e cacheHit é false", async () => {
    const m = model({ inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: 0 }, {
      anthropic: { cacheCreationInputTokens: 2300 },
    });
    const meta = (await finishMetadata(await handleChat(deps(m, clock()), body()))) as Record<string, unknown>;
    // (30 × 0.1 + 2300 × 0.125 + 8 × 0.5) / 1e6 = (3 + 287.5 + 4) / 1e6
    expect(meta.costUsd).toBeCloseTo(294.5 / 1e6, 12);
    expect(meta.cacheHit).toBe(false);
  });

  it("provedor sem informação de cache → cacheHit null", async () => {
    const m = model({ inputTokens: 30, outputTokens: 8, totalTokens: 38 });
    const meta = (await finishMetadata(await handleChat(deps(m, clock()), body()))) as Record<string, unknown>;
    expect(meta.cacheHit).toBeNull();
  });

  it("usa o modelo escolhido com a chave da pessoa (e o provedor dele)", async () => {
    const m = model({ inputTokens: 1000, outputTokens: 200, totalTokens: 1500, reasoningTokens: 300 });
    const res = await handleChat(deps(m, clock()), body({ model: "gemini-3.5-flash-lite" }), USER_KEY);
    const meta = (await finishMetadata(res)) as Record<string, unknown>;
    expect(meta.model).toBe("gemini-3.5-flash-lite");
    expect(meta.provider).toBe("google");
    // Flash-Lite: (1000 × 0.3 + (200 + 300) × 2.5) / 1e6
    expect(meta.costUsd).toBeCloseTo(1550 / 1e6, 12);
  });

  it("modelo fora da tabela de preços → costUsd null (nada inventado)", async () => {
    const m = model({ inputTokens: 10, outputTokens: 5, totalTokens: 15 });
    const res = await handleChat(deps(m, clock()), body({ model: "claude-haiku-4-5" }), USER_KEY);
    const meta = (await finishMetadata(res)) as Record<string, unknown>;
    expect(meta.model).toBe("claude-haiku-4-5");
    expect(meta.costUsd).toBeNull();
  });

  it("sem relógio injetado usa o relógio real: latência é um inteiro ≥ 0", async () => {
    const m = model({ inputTokens: 10, outputTokens: 5, totalTokens: 15 });
    const meta = (await finishMetadata(await handleChat(deps(m), body()))) as Record<string, unknown>;
    expect(Number.isInteger(meta.latencyMs)).toBe(true);
    expect(meta.latencyMs as number).toBeGreaterThanOrEqual(0);
  });

  it("as métricas não carregam a chave nem o texto da pergunta ou da resposta", async () => {
    const m = model({ inputTokens: 10, outputTokens: 5, totalTokens: 15 });
    const res = await handleChat(deps(m, clock()), body({ model: "claude-haiku-5-5" }), USER_KEY);
    const meta = JSON.stringify(await finishMetadata(res));
    expect(meta).not.toContain(USER_KEY);
    expect(meta).not.toContain("Como vence");
    expect(meta).not.toContain("Vence quem tiver");
  });

  it("só o finish leva métricas: o início do stream sai sem elas", async () => {
    const m = model({ inputTokens: 10, outputTokens: 5, totalTokens: 15 });
    const chunks = await sseChunks(await handleChat(deps(m, clock()), body()));
    const withMetadata = chunks.filter((c) => "messageMetadata" in c).map((c) => c.type);
    expect(withMetadata).toEqual(["finish"]);
  });
});

// Phase R: the evals compare the two retrieval modes by latency and by how much context reaches
// the model. The server adds the whole prompt size and the mode it used.
describe("handleChat · métricas para comparar manual inteiro e RAG (Fase R)", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("tokens de entrada = o prompt inteiro (com o que veio do cache); modo full_context", async () => {
    const m = model({ inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: 2300 }, {
      anthropic: { cacheCreationInputTokens: 0 },
    });
    const meta = (await finishMetadata(await handleChat(deps(m, clock()), body()))) as Record<string, unknown>;
    expect(meta.inputTokens).toBe(2330);
    expect(meta.retrievalMode).toBe("full_context");
  });

  it("retriever que depende da pergunta (RAG) → modo rag", async () => {
    const m = model({ inputTokens: 400, outputTokens: 8, totalTokens: 408 });
    const d = deps(m, clock());
    const full = d.retriever;
    const rag = { stablePerGame: false, getContext: full.getContext.bind(full) };
    const meta = (await finishMetadata(await handleChat({ ...d, retriever: rag }, body()))) as Record<string, unknown>;
    expect(meta.retrievalMode).toBe("rag");
    expect(meta.inputTokens).toBe(400);
  });
});

// Phase X, experiment 001: the browser tags 👍/👎 and the other answer events with the variant, so
// the server says which answer style it used.
describe("handleChat · estilo de resposta nas métricas (Fase X)", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("short_first → answerStyle short_first no fim da resposta", async () => {
    const m = model({ inputTokens: 30, outputTokens: 8, totalTokens: 38 });
    const meta = (await finishMetadata(await handleChat({ ...deps(m, clock()), answerStyle: "short_first" }, body()))) as Record<string, unknown>;
    expect(meta.answerStyle).toBe("short_first");
  });
});
