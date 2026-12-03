import type { EvalCase, EvalResult } from "./types";

export type Ask = (c: EvalCase) => Promise<string>;
export type Grade = (c: EvalCase, answer: string) => EvalResult;

export interface Summary {
  total: number;
  passed: number;
  failed: number;
  /** 0 to 1; 0 when there are no cases. */
  passRate: number;
}

export interface ReportMeta {
  promptVersion: string;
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
  results: EvalResult[];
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
        results[i] = grade(c, await ask(c));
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

export function buildReport(results: EvalResult[], meta: ReportMeta): Report {
  return {
    promptVersion: meta.promptVersion,
    model: meta.model,
    baseUrl: meta.baseUrl,
    startedAt: meta.startedAt.toISOString(),
    summary: summarize(results),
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
