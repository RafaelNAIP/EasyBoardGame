import { describe, expect, it, vi } from "vitest";
import { APICallError, type TextStreamPart, type ToolSet } from "ai";
import { answerMetadata, errorOutcome, finishOutcome, safeRecord, type AnswerContext } from "@/lib/server/chat-metrics";
import type { GenerationRecord } from "@/lib/server/llm-telemetry";

// What the server measures about one answer: the AnswerMetrics of the stream's "finish" (Phase M)
// and the per-answer fields of the trace (Phase O). End to end in chat-handler-metrics/telemetry.

type Part = TextStreamPart<ToolSet>;
/** Only the fields the metadata reads; the rest of a real stream part doesn't matter here. */
const part = (p: Record<string, unknown>) => ({ part: p as unknown as Part });

const HAIKU: AnswerContext = {
  model: "claude-haiku-5-5",
  provider: "anthropic",
  retrievalMode: "full_context",
  answerStyle: "control",
};

describe("answerMetadata", () => {
  it("só o 'finish' leva métricas; as outras partes → undefined", () => {
    const metadata = answerMetadata(HAIKU, () => 1830);
    expect(metadata(part({ type: "text-delta", id: "t1", text: "oi" }))).toBeUndefined();
    expect(metadata(part({ type: "finish-step", providerMetadata: undefined }))).toBeUndefined();
    const finish = metadata(part({ type: "finish", totalUsage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } }));
    expect(finish?.latencyMs).toBe(1830);
  });

  it("anthropic: tamanho do prompt inteiro, custo e cache, com a escrita vinda do último finish-step", () => {
    const metadata = answerMetadata(HAIKU, () => 1830);
    metadata(part({ type: "finish-step", providerMetadata: { anthropic: { cacheCreationInputTokens: 200 } } }));
    const metrics = metadata(
      part({ type: "finish", totalUsage: { inputTokens: 1000, outputTokens: 100, totalTokens: 1100, cachedInputTokens: 3000 } }),
    );
    expect(metrics).toEqual({
      model: "claude-haiku-5-5",
      provider: "anthropic",
      latencyMs: 1830,
      inputTokens: 4200,
      outputTokens: 100,
      costUsd: 205 / 1e6,
      cacheHit: true,
      retrievalMode: "full_context",
      answerStyle: "control",
    });
  });

  it("provedor sem informação de cache → cacheHit null; latência lida na hora do finish", () => {
    let clock = 10;
    const metadata = answerMetadata({ ...HAIKU, retrievalMode: "rag", answerStyle: "short_first" }, () => clock);
    clock = 2500;
    const metrics = metadata(part({ type: "finish", totalUsage: { inputTokens: 1000, outputTokens: 100, totalTokens: 1100 } }));
    expect(metrics).toEqual({
      model: "claude-haiku-5-5",
      provider: "anthropic",
      latencyMs: 2500,
      inputTokens: 1000,
      outputTokens: 100,
      costUsd: 150 / 1e6,
      cacheHit: null,
      retrievalMode: "rag",
      answerStyle: "short_first",
    });
  });

  it("google: o input já inclui o cache e o raciocínio entra no custo", () => {
    const metadata = answerMetadata({ ...HAIKU, model: "gemini-3.5-flash-lite", provider: "google" }, () => 0);
    const metrics = metadata(
      part({
        type: "finish",
        totalUsage: { inputTokens: 1000, outputTokens: 100, totalTokens: 1100, cachedInputTokens: 400, reasoningTokens: 50 },
      }),
    );
    expect(metrics).toMatchObject({ inputTokens: 1000, outputTokens: 100, cacheHit: true, provider: "google" });
    expect(metrics?.costUsd).toBeCloseTo(567 / 1e6, 15);
  });

  it("cache lido = 0 → cacheHit false", () => {
    const metadata = answerMetadata(HAIKU, () => 0);
    const metrics = metadata(
      part({ type: "finish", totalUsage: { inputTokens: 10, outputTokens: 1, totalTokens: 11, cachedInputTokens: 0 } }),
    );
    expect(metrics?.cacheHit).toBe(false);
  });
});

describe("finishOutcome", () => {
  const usage = { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 3000, cacheWriteTokens: 200 };

  it("resposta normal: tokens, custo e motivo, sem erro", () => {
    expect(finishOutcome("claude-haiku-5-5", usage, undefined, "stop")).toEqual({
      ...usage,
      costUsd: 205 / 1e6,
      finishReason: "stop",
      error: null,
    });
  });

  it("recusa (content-filter) → erro 'refused' sem status, com os tokens gastos", () => {
    expect(finishOutcome("claude-haiku-5-5", usage, undefined, "content-filter")).toEqual({
      ...usage,
      costUsd: 205 / 1e6,
      finishReason: "content-filter",
      error: { kind: "refused", httpStatus: null },
    });
  });

  it("modelo sem preço → custo null", () => {
    expect(finishOutcome("mock", usage, undefined, "stop").costUsd).toBeNull();
  });

  it("raciocínio do Gemini entra no custo", () => {
    const g = { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 400, cacheWriteTokens: null };
    expect(finishOutcome("gemini-3.5-flash-lite", g, 50, "stop").costUsd).toBeCloseTo(567 / 1e6, 15);
  });
});

describe("errorOutcome", () => {
  const NO_USAGE = {
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    costUsd: null,
    finishReason: null,
  };

  it("erro do provedor → tipo da mensagem amigável e status HTTP, nunca o texto", () => {
    const error = new APICallError({
      message: "segredo",
      url: "https://api.example",
      requestBodyValues: {},
      statusCode: 429,
      isRetryable: false,
    });
    const outcome = errorOutcome(error);
    expect(outcome).toEqual({ ...NO_USAGE, error: { kind: "rateLimited", httpStatus: 429 } });
    expect(JSON.stringify(outcome)).not.toContain("segredo");
  });

  it("erro sem status → httpStatus null", () => {
    expect(errorOutcome(new Error("x"))).toEqual({ ...NO_USAGE, error: { kind: "generic", httpStatus: null } });
  });
});

describe("safeRecord", () => {
  const record: GenerationRecord = {
    traceId: "t",
    gameId: "azul",
    model: "claude-haiku-5-5",
    provider: "anthropic",
    latencyMs: 1,
    inputTokens: 1,
    outputTokens: 1,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    costUsd: null,
    finishReason: "stop",
    retrievalMode: "full_context",
    answerStyle: "control",
    chunkIds: ["azul#full"],
    error: null,
  };

  it("entrega o registro ao gravador", () => {
    const recorder = vi.fn();
    safeRecord(recorder, record);
    expect(recorder).toHaveBeenCalledWith(record);
  });

  it("sem gravador, gravador que lança ou que rejeita: nunca chega à resposta", async () => {
    expect(() => safeRecord(undefined, record)).not.toThrow();
    expect(() =>
      safeRecord(() => {
        throw new Error("caiu");
      }, record),
    ).not.toThrow();
    const rejecting = vi.fn(async () => {
      throw new Error("rede");
    });
    expect(() => safeRecord(rejecting, record)).not.toThrow();
    await new Promise((r) => setTimeout(r, 0)); // an unhandled rejection would fail the run
    expect(rejecting).toHaveBeenCalledTimes(1);
  });
});
