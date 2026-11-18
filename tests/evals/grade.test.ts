import { describe, expect, it } from "vitest";
import { grade } from "../../evals/grade";
import type { EvalCase } from "../../evals/types";
import { NOT_FOUND_ANSWER } from "@/lib/core/prompt";

const NOT_FOUND: EvalCase = {
  id: "nf",
  gameId: "exemplo",
  question: "Posso trocar cartas?",
  mode: "consulta",
  expect: "not_found",
};

const ANSWER: EvalCase = {
  id: "ans",
  gameId: "exemplo",
  question: "Com quantas moedas começa?",
  mode: "consulta",
  expect: "answer",
  mustInclude: ["3 moedas", "Banco"],
  mustNotInclude: ["5 moedas"],
  expectedCitation: "2",
};

const GOOD = "Cada jogador começa com **3 moedas** do banco. (Fonte: 2. Preparação, p. 2)";

describe("grade · caso not_found", () => {
  it("passa quando a resposta começa com a frase exata", () => {
    const r = grade(NOT_FOUND, `${NOT_FOUND_ANSWER}. O manual não fala de troca.`);
    expect(r).toEqual({
      caseId: "nf",
      passed: true,
      answer: `${NOT_FOUND_ANSWER}. O manual não fala de troca.`,
      failures: [],
    });
  });

  it("aceita espaços e negrito antes da frase", () => {
    expect(grade(NOT_FOUND, `\n  **${NOT_FOUND_ANSWER}**.`).passed).toBe(true);
  });

  it("falha quando o bot inventa uma regra", () => {
    const r = grade(NOT_FOUND, "Sim, pode trocar 1 carta por turno. (Fonte: 3. Turno, p. 3)");
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual([`esperava "${NOT_FOUND_ANSWER}" no início da resposta`]);
  });

  it("falha quando a frase aparece só no meio (depois de inventar algo)", () => {
    const r = grade(NOT_FOUND, `Pode trocar, acho. ${NOT_FOUND_ANSWER}.`);
    expect(r.passed).toBe(false);
  });

  it("ignora mustInclude/expectedCitation em casos not_found", () => {
    const r = grade({ ...NOT_FOUND, mustInclude: ["troca"], expectedCitation: "9" }, `${NOT_FOUND_ANSWER}.`);
    expect(r.failures).toEqual([]);
  });
});

describe("grade · caso answer", () => {
  it("passa com termos (sem diferenciar maiúsculas) e citação certa", () => {
    expect(grade(ANSWER, GOOD)).toEqual({ caseId: "ans", passed: true, answer: GOOD, failures: [] });
  });

  it("falha quando responde 'não encontrei' para uma regra que existe", () => {
    const r = grade({ ...ANSWER, mustInclude: [], expectedCitation: undefined }, `${NOT_FOUND_ANSWER}.`);
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual([`respondeu "${NOT_FOUND_ANSWER}" para uma regra que existe no manual`]);
  });

  it("lacunas apontadas no fim (ex.: 'Detalhes') não reprovam a resposta", () => {
    const aula = `${GOOD}\n\n## Detalhes\nO manual não diz o que acontece se o baralho acabar: ${NOT_FOUND_ANSWER.toLowerCase()}.`;
    expect(grade(ANSWER, aula)).toEqual({ caseId: "ans", passed: true, answer: aula, failures: [] });
  });

  it("recusa no início reprova mesmo com espaços/negrito antes", () => {
    const r = grade({ ...ANSWER, mustInclude: [], expectedCitation: undefined }, `\n **${NOT_FOUND_ANSWER}**.`);
    expect(r.failures).toEqual([`respondeu "${NOT_FOUND_ANSWER}" para uma regra que existe no manual`]);
  });

  it("detecta 'não encontrei' sem diferenciar maiúsculas", () => {
    const r = grade({ ...ANSWER, mustInclude: [], expectedCitation: undefined }, "NÃO ENCONTREI ISSO NO MANUAL");
    expect(r.passed).toBe(false);
  });

  it("lista cada termo obrigatório que faltou, na ordem do gabarito", () => {
    const r = grade(ANSWER, "Começa com moedas. (Fonte: 2. Preparação, p. 2)");
    expect(r.failures).toEqual(['faltou: "3 moedas"', 'faltou: "Banco"']);
  });

  it("lista cada termo proibido que apareceu (sem diferenciar maiúsculas)", () => {
    const r = grade(ANSWER, `${GOOD} Na versão avançada são 5 MOEDAS.`);
    expect(r.failures).toEqual(['não podia conter: "5 moedas"']);
  });

  it("falha sem nenhuma citação", () => {
    const r = grade(ANSWER, "Cada jogador começa com 3 moedas do banco.");
    expect(r.failures).toEqual(["faltou citar a seção/página 2 em (Fonte: …)"]);
  });

  it("falha quando cita outra seção", () => {
    const r = grade(ANSWER, "3 moedas do banco. (Fonte: 3. Turno, p. 3)");
    expect(r.failures).toEqual(["faltou citar a seção/página 2 em (Fonte: …)"]);
  });

  it("o número citado fora de (Fonte: …) não conta", () => {
    const r = grade(ANSWER, "3 moedas do banco, veja a seção 2. (Fonte: 3. Turno, p. 3)");
    expect(r.passed).toBe(false);
  });

  it("subseção conta como a seção (2.1 cita a 2)", () => {
    expect(grade(ANSWER, "3 moedas do banco. (Fonte: 2.1 Moedas)").passed).toBe(true);
  });

  it("número que só contém o esperado não conta (12, 1.2, 20, p. 21)", () => {
    expect(grade(ANSWER, "3 moedas do banco. (Fonte: 12. Extras)").passed).toBe(false);
    expect(grade(ANSWER, "3 moedas do banco. (Fonte: 1.2 Itens)").passed).toBe(false);
    expect(grade(ANSWER, "3 moedas do banco. (Fonte: 20. Fim, p. 21)").passed).toBe(false);
  });

  it("aceita a citação em qualquer uma de várias fontes (;)", () => {
    expect(grade(ANSWER, "3 moedas do banco. (Fonte: 1. Componentes; 2. Preparação, p. 2)").passed).toBe(true);
  });

  it("aceita a página citada (p. 2)", () => {
    expect(grade(ANSWER, "3 moedas do banco. (Fonte: Preparação, p. 2)").passed).toBe(true);
  });

  it("junta todas as falhas de uma resposta ruim", () => {
    const r = grade(ANSWER, "Começa com 5 moedas.");
    expect(r.failures).toEqual([
      'faltou: "3 moedas"',
      'faltou: "Banco"',
      'não podia conter: "5 moedas"',
      "faltou citar a seção/página 2 em (Fonte: …)",
    ]);
  });

  it("sem mustInclude/mustNotInclude/expectedCitation: só exige não ser 'não encontrei'", () => {
    const c: EvalCase = { ...ANSWER, mustInclude: undefined, mustNotInclude: undefined, expectedCitation: undefined };
    expect(grade(c, "Qualquer resposta.").passed).toBe(true);
  });
});
