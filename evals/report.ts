import type { EvalCase, EvalResult } from "./types";

export type Ask = (c: EvalCase) => Promise<string>;
export type Grade = (c: EvalCase, answer: string) => EvalResult;

export interface Summary {
  total: number;
  passed: number;
  failed: number;
  /** 0 a 1; 0 quando não há casos. */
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

/** Roda os casos com concorrência limitada; erro num caso vira falha daquele caso. */
export async function runCases(
  cases: EvalCase[],
  ask: Ask,
  grade: Grade,
  opts: { concurrency: number },
): Promise<EvalResult[]> {
  const results = new Array<EvalResult>(cases.length);
  let next = 0;

  // N "trabalhadores" puxam o próximo caso livre; cada resultado vai para o índice do caso.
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
 * Recorrige respostas já salvas com o `grade` e o gabarito atuais (sem gastar tokens).
 * Mantém a ordem do relatório; caso que saiu do gabarito vira falha; erro salvo continua erro.
 */
export function regradeResults(saved: EvalResult[], cases: EvalCase[], grade: Grade): EvalResult[] {
  const byId = new Map(cases.map((c) => [c.id, c]));
  return saved.map((r) => {
    // Pergunta que falhou na rede (runCases grava "erro: …") não tem resposta para recorrigir.
    if (r.failures.some((f) => f.startsWith("erro: "))) return r;
    const c = byId.get(r.caseId);
    if (!c) return { caseId: r.caseId, passed: false, answer: r.answer, failures: ["caso não está mais no gabarito"] };
    return grade(c, r.answer);
  });
}

/** Nome do arquivo em evals/results/ (sem ":" para funcionar no Windows). */
export function reportFileName(date: Date): string {
  return `${date.toISOString().replace(/[:.]/g, "-")}.json`;
}
