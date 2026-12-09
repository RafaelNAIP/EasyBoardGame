import { ANSWER_STYLES, promptVersion, type AnswerStyle } from "../lib/core/prompt";
import type { EvalCase, EvalMetrics, EvalResult } from "./types";

/** The answer text, or the text with what was measured (Phase R). */
export type Ask = (c: EvalCase) => Promise<string | { text: string; metrics: EvalMetrics }>;
export type Grade = (c: EvalCase, answer: string) => EvalResult;

export interface Summary {
  total: number;
  passed: number;
  failed: number;
  /** 0 to 1; 0 when there are no cases. */
  passRate: number;
}

export interface ReportMeta {
  /** Fallback label, used only when no answer carried the server's metadata. */
  promptVersion: string;
  /** Fallback label, used only when no answer carried the server's metadata. */
  model: string;
  baseUrl: string;
  startedAt: Date;
}

export interface Report {
  promptVersion: string;
  model: string;
  baseUrl: string;
  startedAt: string;
  summary: Summary;
  /** Only when the run measured latency and tokens (Phase R). */
  performance?: PerformanceSummary;
  results: EvalResult[];
}

export interface PerformanceSummary {
  /** Cases with metrics (the ones that got an answer). */
  measured: number;
  latencyMs: { p50: number; p95: number };
  /** Whole prompt per question; null when no provider reported it. */
  inputTokens: { mean: number; p50: number } | null;
  /** Sum over the run; null when no case had a price. */
  costUsd: number | null;
  /** Modes the server reported, sorted: one item when RETRIEVAL_MODE fixed the mode. */
  retrievalModes: string[];
}

/** Runs the cases with limited concurrency; an error in a case becomes a failure of that case. */
export async function runCases(
  cases: EvalCase[],
  ask: Ask,
  grade: Grade,
  opts: { concurrency: number },
): Promise<EvalResult[]> {
  const results = new Array<EvalResult>(cases.length);
  let next = 0;

  // N "workers" pull the next free case; each result goes to the case's index.
  async function worker(): Promise<void> {
    while (next < cases.length) {
      const i = next++;
      const c = cases[i]!;
      try {
        const asked = await ask(c);
        results[i] =
          typeof asked === "string" ? grade(c, asked) : { ...grade(c, asked.text), metrics: asked.metrics };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        results[i] = { caseId: c.id, passed: false, answer: "", failures: [`erro: ${msg}`] };
      }
    }
  }

  const workers = Math.max(1, Math.min(opts.concurrency, cases.length));
  await Promise.all(Array.from({ length: workers }, worker));
  return results;
}

export function summarize(results: EvalResult[]): Summary {
  const total = results.length;
  const passed = results.filter((r) => r.passed).length;
  return { total, passed, failed: total - passed, passRate: total === 0 ? 0 : passed / total };
}

export function formatTable(results: EvalResult[]): string {
  const lines = results.map((r) => (r.passed ? `✓ ${r.caseId}` : `✗ ${r.caseId} — ${r.failures.join("; ")}`));
  const s = summarize(results);
  return [...lines, "", `${s.passed}/${s.total} casos passaram (${Math.round(s.passRate * 100)}%)`].join("\n");
}

/** Label shown when the answers of one run disagree with each other. */
export const MIXED = "misto";

/** The one value all answers agree on; MIXED if they differ; null if none reported it. */
function agreed(values: Array<string | null | undefined>): string | null {
  const seen = [...new Set(values.filter((v): v is string => typeof v === "string"))];
  if (seen.length === 0) return null;
  return seen.length === 1 ? seen[0]! : MIXED;
}

/**
 * Model and prompt variant come from what the server reported in each answer (its `model` and
 * `answerStyle`), never from the terminal running the eval; the server may have other env vars.
 */
export function buildReport(results: EvalResult[], meta: ReportMeta): Report {
  const metrics = results.flatMap((r) => (r.metrics ? [r.metrics] : []));
  const model = agreed(metrics.map((m) => m.model)) ?? meta.model;
  const style = agreed(metrics.map((m) => m.answerStyle));
  const version =
    style === null
      ? meta.promptVersion
      : style === MIXED
        ? MIXED
        : ANSWER_STYLES.includes(style as AnswerStyle)
          ? promptVersion(style as AnswerStyle)
          : style;
  return {
    promptVersion: version,
    model,
    baseUrl: meta.baseUrl,
    startedAt: meta.startedAt.toISOString(),
    summary: summarize(results),
    ...withPerformance(results),
    results,
  };
}

/**
 * Regrades already saved answers with the current `grade` and gabarito (without spending tokens).
 * Keeps the report order; a case removed from the gabarito becomes a failure; a saved error stays an error.
 */
export function regradeResults(saved: EvalResult[], cases: EvalCase[], grade: Grade): EvalResult[] {
  const byId = new Map(cases.map((c) => [c.id, c]));
  return saved.map((r) => {
    // A question that failed on the network (runCases saves "erro: …") has no answer to regrade.
    if (r.failures.some((f) => f.startsWith("erro: "))) return r;
    const c = byId.get(r.caseId);
    if (!c) return { caseId: r.caseId, passed: false, answer: r.answer, failures: ["caso não está mais no gabarito"] };
    return grade(c, r.answer);
  });
}

/** File name in evals/results/ (no ":" so it works on Windows). */
export function reportFileName(date: Date): string {
  return `${date.toISOString().replace(/[:.]/g, "-")}.json`;
}

function withPerformance(results: EvalResult[]): { performance?: PerformanceSummary } {
  const performance = performanceSummary(results);
  return performance ? { performance } : {};
}

/** Nearest-rank percentile (p in 0..100); null for an empty list. */
export function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1]!;
}

/** Latency, prompt size and cost of a run; null when no result carries metrics. */
export function performanceSummary(results: EvalResult[]): PerformanceSummary | null {
  const metrics = results.flatMap((r) => (r.metrics ? [r.metrics] : []));
  if (metrics.length === 0) return null;
  const latencies = metrics.map((m) => m.latencyMs);
  const tokens = metrics.flatMap((m) => (m.inputTokens === null ? [] : [m.inputTokens]));
  const costs = metrics.flatMap((m) => (m.costUsd === null ? [] : [m.costUsd]));
  return {
    measured: metrics.length,
    latencyMs: { p50: percentile(latencies, 50)!, p95: percentile(latencies, 95)! },
    inputTokens:
      tokens.length === 0
        ? null
        : { mean: Math.round(tokens.reduce((a, b) => a + b, 0) / tokens.length), p50: percentile(tokens, 50)! },
    costUsd: costs.length === 0 ? null : costs.reduce((a, b) => a + b, 0),
    retrievalModes: [...new Set(metrics.flatMap((m) => (m.retrievalMode ? [m.retrievalMode] : [])))].sort(),
  };
}

/** One line for the terminal. */
export function formatPerformance(s: PerformanceSummary): string {
  const seconds = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
  const tokens = s.inputTokens ? `média ${s.inputTokens.mean}, p50 ${s.inputTokens.p50}` : "?";
  const cost = s.costUsd === null ? "?" : `US$ ${s.costUsd.toFixed(4)}`;
  return (
    `Modo ${s.retrievalModes.join(" + ") || "?"} · latência p50 ${seconds(s.latencyMs.p50)}, ` +
    `p95 ${seconds(s.latencyMs.p95)} · tokens de entrada: ${tokens} · custo ${cost} (${s.measured} casos)`
  );
}

/** EVAL_CONCURRENCY: a positive integer; unset or empty = 2 (low on purpose: avoids the provider's 429). */
export function parseConcurrency(raw: string | undefined): number {
  if (raw === undefined || raw.trim() === "") return 2;
  if (!/^\d+$/.test(raw.trim()) || Number(raw) < 1) {
    throw new Error(`EVAL_CONCURRENCY inválido: "${raw}" (use um inteiro maior que zero, ex.: 2)`);
  }
  return Number(raw);
}

/** Latency measured here + the server's finish metadata (Phase R). Unknown fields → null. */
export function toMetrics(latencyMs: number, server: Record<string, unknown> | null): EvalMetrics {
  const num = (v: unknown) => (typeof v === "number" ? v : null);
  return {
    latencyMs,
    inputTokens: num(server?.inputTokens),
    outputTokens: num(server?.outputTokens),
    costUsd: num(server?.costUsd),
    retrievalMode: typeof server?.retrievalMode === "string" ? server.retrievalMode : null,
  };
}
