import { describe, expect, it } from "vitest";
import { percentile, performanceSummary, formatPerformance, toMetrics } from "../../evals/report";
import { runCases } from "../../evals/report";
import type { EvalCase, EvalResult } from "../../evals/types";

// Phase R: latency (p50/p95) and input tokens per eval run, to compare full_context and rag.

const kase = (id: string): EvalCase => ({ id, gameId: "exemplo", question: id, mode: "consulta", expect: "answer" });
const withMetrics = (id: string, latencyMs: number, inputTokens: number | null, mode = "rag"): EvalResult => ({
  caseId: id,
  passed: true,
  answer: "x",
  failures: [],
  metrics: { latencyMs, inputTokens, outputTokens: 10, costUsd: 0.001, retrievalMode: mode },
});

describe("percentile (nearest rank)", () => {
  it("p50 e p95 de 1..20", () => {
    const xs = Array.from({ length: 20 }, (_, i) => 20 - i);
    expect(percentile(xs, 50)).toBe(10);
    expect(percentile(xs, 95)).toBe(19);
    expect(percentile(xs, 100)).toBe(20);
  });

  it("um valor só, e lista vazia → null", () => {
    expect(percentile([7], 95)).toBe(7);
    expect(percentile([], 50)).toBeNull();
  });
});

describe("performanceSummary", () => {
  it("latência p50/p95, tokens de entrada (média e p50), custo total e os modos vistos", () => {
    const results = [
      withMetrics("a", 1000, 2000),
      withMetrics("b", 3000, 4000),
      withMetrics("c", 2000, null),
      { caseId: "d", passed: false, answer: "", failures: ["erro: HTTP 500"] },
    ];
    expect(performanceSummary(results)).toEqual({
      measured: 3,
      latencyMs: { p50: 2000, p95: 3000 },
      inputTokens: { mean: 3000, p50: 2000 },
      costUsd: expect.closeTo(0.003, 9),
      retrievalModes: ["rag"],
    });
  });

  it("modos misturados aparecem todos, em ordem", () => {
    const s = performanceSummary([withMetrics("a", 1, 1, "rag"), withMetrics("b", 1, 1, "full_context")]);
    expect(s?.retrievalModes).toEqual(["full_context", "rag"]);
  });

  it("nenhum resultado com métricas → null", () => {
    expect(performanceSummary([{ caseId: "a", passed: true, answer: "x", failures: [] }])).toBeNull();
  });
});

describe("formatPerformance", () => {
  it("uma linha legível com modo, latência e tokens", () => {
    const s = performanceSummary([withMetrics("a", 1000, 2000), withMetrics("b", 3000, 4000)])!;
    expect(formatPerformance(s)).toBe(
      "Modo rag · latência p50 1.0 s, p95 3.0 s · tokens de entrada: média 3000, p50 2000 · custo US$ 0.0020 (2 casos)",
    );
  });
});

describe("runCases com métricas", () => {
  it("quando o ask devolve texto + métricas, o resultado corrigido leva as métricas junto", async () => {
    const metrics = { latencyMs: 900, inputTokens: 50, outputTokens: 5, costUsd: null, retrievalMode: "rag" };
    const results = await runCases(
      [kase("a")],
      async () => ({ text: "resposta", metrics }),
      (c, answer) => ({ caseId: c.id, passed: answer === "resposta", answer, failures: [] }),
      { concurrency: 1 },
    );
    expect(results).toEqual([{ caseId: "a", passed: true, answer: "resposta", failures: [], metrics }]);
  });
});

describe("toMetrics", () => {
  it("latência daqui + números do servidor; campo ausente ou de outro tipo → null", () => {
    expect(
      toMetrics(1200, { inputTokens: 2330, outputTokens: 8, costUsd: 0.0003, retrievalMode: "rag", model: "x" }),
    ).toEqual({ latencyMs: 1200, inputTokens: 2330, outputTokens: 8, costUsd: 0.0003, retrievalMode: "rag" });
    expect(toMetrics(900, { inputTokens: "2330", retrievalMode: 1 })).toEqual({
      latencyMs: 900,
      inputTokens: null,
      outputTokens: null,
      costUsd: null,
      retrievalMode: null,
    });
    expect(toMetrics(900, null)).toEqual({
      latencyMs: 900,
      inputTokens: null,
      outputTokens: null,
      costUsd: null,
      retrievalMode: null,
    });
  });
});
