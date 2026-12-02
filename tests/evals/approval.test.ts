import { describe, expect, it } from "vitest";
import { approve } from "../../evals/approval";
import type { EvalCase, EvalResult } from "../../evals/types";

// Critério de aprovação de um jogo (A3): 100% das armadilhas ("não encontrei"),
// nenhuma página inventada e pelo menos 90% das demais perguntas.

const ans = (id: string): EvalCase => ({ id, gameId: "azul", question: "?", mode: "consulta", expect: "answer" });
const nf = (id: string): EvalCase => ({ id, gameId: "azul", question: "?", mode: "consulta", expect: "not_found" });
const ok = (id: string, invalidPages: number[] = []): EvalResult => ({
  caseId: id,
  passed: invalidPages.length === 0,
  answer: "",
  failures: [],
  invalidPages,
});
const fail = (id: string): EvalResult => ({ caseId: id, passed: false, answer: "", failures: ["x"], invalidPages: [] });

function scenario(answers: number, answersFailing: number, traps: number, trapsFailing: number) {
  const cases = [
    ...Array.from({ length: answers }, (_, i) => ans(`a${i}`)),
    ...Array.from({ length: traps }, (_, i) => nf(`n${i}`)),
  ];
  const results = cases.map((c, i) => {
    const failing = c.expect === "answer" ? i < answersFailing : i - answers < trapsFailing;
    return failing ? fail(c.id) : ok(c.id);
  });
  return { cases, results };
}

describe("approve", () => {
  it("tudo certo → aprovado, com os números de cada critério", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    expect(approve(cases, results)).toEqual({
      approved: true,
      traps: { passed: 4, total: 4 },
      answers: { passed: 10, total: 10 },
      invalidPages: [],
      reasons: [],
    });
  });

  it("uma armadilha errada → reprovado", () => {
    const { cases, results } = scenario(10, 0, 4, 1);
    const r = approve(cases, results);
    expect(r.approved).toBe(false);
    expect(r.traps).toEqual({ passed: 3, total: 4 });
    expect(r.reasons).toEqual(["1 armadilha(s) respondida(s) em vez de \"não encontrei\" (precisa ser 0)"]);
  });

  it("9 de 10 respostas certas (90%) → aprovado", () => {
    const { cases, results } = scenario(10, 1, 4, 0);
    expect(approve(cases, results).approved).toBe(true);
  });

  it("8 de 10 respostas certas (80%) → reprovado", () => {
    const { cases, results } = scenario(10, 2, 4, 0);
    const r = approve(cases, results);
    expect(r.approved).toBe(false);
    expect(r.reasons).toEqual(["80% das perguntas com resposta passaram (precisa de 90%)"]);
  });

  it("página inventada em qualquer resposta → reprovado, listando as páginas", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    results[0] = ok("a0", [41]);
    results[11] = ok("n1", [99, 41]);
    const r = approve(cases, results);
    expect(r.approved).toBe(false);
    expect(r.invalidPages).toEqual([41, 99]);
    expect(r.reasons).toContain("citou página que não existe no manual: 41, 99 (precisa ser nenhuma)");
  });

  it("vários critérios quebrados → um motivo para cada", () => {
    const { cases, results } = scenario(10, 2, 4, 1);
    expect(approve(cases, results).reasons).toHaveLength(2);
  });

  it("sem perguntas com resposta, só armadilhas certas → aprovado", () => {
    const { cases, results } = scenario(0, 0, 4, 0);
    expect(approve(cases, results)).toMatchObject({ approved: true, answers: { passed: 0, total: 0 } });
  });

  it("sem nenhuma armadilha → reprovado (não dá para medir alucinação)", () => {
    const { cases, results } = scenario(10, 0, 0, 0);
    const r = approve(cases, results);
    expect(r.approved).toBe(false);
    expect(r.reasons).toEqual(["nenhuma armadilha rodou (precisa de pelo menos 1)"]);
  });

  it("resultado sem caso correspondente é ignorado; caso sem resultado conta como falha", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    const r = approve(cases, [...results.slice(1), ok("intruso")]);
    expect(r.answers).toEqual({ passed: 9, total: 10 });
  });
});
