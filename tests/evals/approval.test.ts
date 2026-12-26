import { describe, expect, it } from "vitest";
import { approve } from "../../evals/approval";
import type { EvalCase, EvalResult } from "../../evals/types";

// Approval criteria for a game (A3): 100% of the traps ("não encontrei"),
// no made-up page and at least 90% of the other questions.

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

  // Phase R follow-up: a trap can fail only because the answer mentioned the search ("os trechos que
  // tenho"), with the right "não encontrei". That is not making up a rule and gets its own reason.
  const leak = (id: string): EvalResult => ({
    caseId: id,
    passed: false,
    answer: "",
    failures: ['falou da busca para a pessoa: "os trechos que tenho"'],
    invalidPages: [],
  });

  it("armadilha que só falou da busca → motivo próprio, não conta como resposta inventada", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    results[10] = leak("n0");
    results[11] = leak("n1");
    const r = approve(cases, results);
    expect(r.approved).toBe(false);
    expect(r.traps).toEqual({ passed: 2, total: 4 });
    expect(r.reasons).toEqual([
      '2 armadilha(s) com "não encontrei" certo, mas falando da busca para a pessoa (precisa ser 0)',
    ]);
  });

  it("armadilhas dos dois tipos → um motivo para cada, com a contagem certa", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    results[10] = leak("n0");
    results[11] = fail("n1");
    results[12] = { ...fail("n2"), failures: ['esperava "não encontrei" no início da resposta', 'falou da busca para a pessoa: "o contexto fornecido"'] };
    expect(approve(cases, results).reasons).toEqual([
      '2 armadilha(s) respondida(s) em vez de "não encontrei" (precisa ser 0)',
      '1 armadilha(s) com "não encontrei" certo, mas falando da busca para a pessoa (precisa ser 0)',
    ]);
  });

  it("armadilha sem resultado continua contando como respondida, não como fala da busca", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    expect(approve(cases, results.slice(0, 13)).reasons).toEqual([
      '1 armadilha(s) respondida(s) em vez de "não encontrei" (precisa ser 0)',
    ]);
  });
});

// A wrong icon used to hide inside the 90% (swapping icon descriptions on purpose still approved
// 3 of 4 games). Every icon question must pass now. Approved by the user on 2026-12-26.
describe("approve · perguntas de ícone (100%)", () => {
  /** 20 ordinary questions + 4 traps, all right, plus one icon question with this id. */
  function withIcon(id: string, result: EvalResult | null) {
    const { cases, results } = scenario(20, 0, 4, 0);
    return approve([...cases, ans(id)], result ? [...results, result] : results);
  }

  it.each(["azul-padrao-icone-moeda", "azul-padrao-en-icone-moeda", "azul-icone-moeda-no-canto"])(
    "%s errada → reprovado, mesmo com mais de 90% certas",
    (id) => {
      const r = withIcon(id, fail(id));
      expect(r.approved).toBe(false);
      expect(r.answers).toEqual({ passed: 20, total: 21 });
      expect(r.reasons).toEqual([`1 pergunta(s) de ícone errada(s) (precisa ser 0): ${id}`]);
    },
  );

  it("pergunta de ícone certa → aprovado", () => {
    expect(withIcon("azul-icone-moeda", ok("azul-icone-moeda"))).toMatchObject({ approved: true, reasons: [] });
  });

  it("pergunta de ícone sem resultado conta como errada", () => {
    expect(withIcon("azul-icone-moeda", null).reasons).toEqual([
      "1 pergunta(s) de ícone errada(s) (precisa ser 0): azul-icone-moeda",
    ]);
  });

  it("várias erradas → conta e lista todas, na ordem dos casos", () => {
    const { cases, results } = scenario(30, 0, 4, 0);
    const icons = ["azul-icone-b", "azul-padrao-icone-a"];
    expect(approve([...cases, ...icons.map(ans)], [...results, ...icons.map(fail)]).reasons).toEqual([
      "2 pergunta(s) de ícone errada(s) (precisa ser 0): azul-icone-b, azul-padrao-icone-a",
    ]);
  });

  it("'icone' no meio do nome não é pergunta de ícone: valem os 90%", () => {
    expect(withIcon("azul-regra-do-icone-raro", fail("azul-regra-do-icone-raro")).approved).toBe(true);
  });

  it("armadilha com nome de ícone continua só com o motivo de armadilha", () => {
    const { cases, results } = scenario(10, 0, 4, 0);
    expect(approve([...cases, nf("azul-icone-falso")], [...results, fail("azul-icone-falso")]).reasons).toEqual([
      '1 armadilha(s) respondida(s) em vez de "não encontrei" (precisa ser 0)',
    ]);
  });
});
