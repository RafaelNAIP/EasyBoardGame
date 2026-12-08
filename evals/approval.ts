import type { EvalCase, EvalResult } from "./types";
import { RETRIEVAL_LEAK } from "./grade";

/**
 * Approval criteria for a game (A3):
 * - 100% of the traps (not_found cases) answered with "não encontrei";
 * - no made-up page in any answer;
 * - at least 90% of the answerable questions right.
 * A case without a result counts as a failure; a result without a case is ignored.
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
    // A trap that only mentioned the search kept the right "não encontrei": a different problem
    // from making up an answer, so it gets its own reason (both still fail the game).
    const failedTraps = cases.filter((c) => c.expect === "not_found" && byId.get(c.id)?.passed !== true);
    const onlyLeak = (c: EvalCase) => {
      const failures = byId.get(c.id)?.failures ?? [];
      return failures.length > 0 && failures.every((f) => f.startsWith(RETRIEVAL_LEAK));
    };
    const leaked = failedTraps.filter(onlyLeak).length;
    const answered = failedTraps.length - leaked;
    if (answered > 0) {
      reasons.push(`${answered} armadilha(s) respondida(s) em vez de "não encontrei" (precisa ser 0)`);
    }
    if (leaked > 0) {
      reasons.push(
        `${leaked} armadilha(s) com "não encontrei" certo, mas falando da busca para a pessoa (precisa ser 0)`,
      );
    }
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
