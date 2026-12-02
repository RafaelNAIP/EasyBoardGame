import type { EvalCase, EvalResult } from "./types";

/**
 * Critério de aprovação de um jogo (A3):
 * - 100% das armadilhas (casos not_found) com "não encontrei";
 * - nenhuma página inventada em nenhuma resposta;
 * - pelo menos 90% das perguntas com resposta.
 * Caso sem resultado conta como falha; resultado sem caso é ignorado.
 */
export const MIN_ANSWER_RATE = 0.9;

export interface Approval {
  approved: boolean;
  traps: { passed: number; total: number };
  answers: { passed: number; total: number };
  invalidPages: number[];
  reasons: string[];
}

export function approve(cases: EvalCase[], results: EvalResult[]): Approval {
  const byId = new Map(results.map((r) => [r.caseId, r]));
  const count = (expect: EvalCase["expect"]) => {
    const subset = cases.filter((c) => c.expect === expect);
    return { passed: subset.filter((c) => byId.get(c.id)?.passed === true).length, total: subset.length };
  };
  const traps = count("not_found");
  const answers = count("answer");
  const invalidPages = [
    ...new Set(cases.flatMap((c) => byId.get(c.id)?.invalidPages ?? [])),
  ].sort((a, b) => a - b);

  const reasons: string[] = [];
  if (traps.total === 0) {
    reasons.push("nenhuma armadilha rodou (precisa de pelo menos 1)");
  } else if (traps.passed < traps.total) {
    reasons.push(
      `${traps.total - traps.passed} armadilha(s) respondida(s) em vez de "não encontrei" (precisa ser 0)`,
    );
  }
  if (invalidPages.length > 0) {
    reasons.push(`citou página que não existe no manual: ${invalidPages.join(", ")} (precisa ser nenhuma)`);
  }
  if (answers.total > 0 && answers.passed / answers.total < MIN_ANSWER_RATE) {
    const pct = Math.round((answers.passed / answers.total) * 100);
    reasons.push(`${pct}% das perguntas com resposta passaram (precisa de ${MIN_ANSWER_RATE * 100}%)`);
  }

  return { approved: reasons.length === 0, traps, answers, invalidPages, reasons };
}
