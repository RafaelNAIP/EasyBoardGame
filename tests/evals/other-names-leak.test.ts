import { describe, expect, it } from "vitest";
import { grade } from "../../evals/grade";
import { approve } from "../../evals/approval";
import { NOT_FOUND_ANSWERS } from "@/lib/core/prompt";
import type { EvalCase } from "../../evals/types";

const CASE: EvalCase = {
  id: "names",
  gameId: "exemplo",
  question: "?",
  mode: "consulta",
  expect: "answer",
};
const FAILURE = "falou da lista de outros nomes para a pessoa:";

describe("grade · lista de outros nomes é interna", () => {
  it.each([
    ["pt-BR", "Segundo a lista de equivalências deste manual.", "lista de equivalências"],
    ["pt-BR", "O `outros-nomes` associa os termos.", "outros-nomes"],
    ["pt-BR", "Conforme a LISTA DE OUTROS NOMES.", "lista de outros nomes"],
    ["pt-BR", "A lista de **sinônimos** contém o termo.", "lista de sinônimos"],
    ["pt-BR", "Veja a tabela de equivalencias.", "tabela de equivalencias"],
    ["pt-BR", "No arquivo outros-nomes.json.", "outros-nomes.json"],
    ["en", "According to the equivalence list in the manual.", "equivalence list"],
    ["en", "The list of aliases associates these terms.", "list of aliases"],
    ["en", "As defined in the other names list.", "other names list"],
    ["en", "See the `other-names.json` file.", "other-names.json"],
    ["en", "The synonym list maps the terms.", "synonym list"],
    ["en", "The list of equivalent names confirms this.", "list of equivalent names"],
    ["pt-BR", "Stamina é um dos nomes alternativos para **Resistência**, segundo a lista de termos do manual.", "lista de termos"],
    ["pt-BR", 'Nesta lista, "mestre" corresponde ao **narrador**, o jogador que escolhe a imagem e diz a frase do turno.', 'nesta lista, "mestre" corresponde'],
    ["pt-BR", "Nessa lista, X equivale a Y.", "nessa lista, x equivale"],
    ["pt-BR", "Nesta lista, X é outro nome de Y.", "nesta lista, x é outro nome"],
    ["pt-BR", "HP, na lista de equivalentes, corresponde à **Resistência** do agente.", "lista de equivalentes"],
    ["en", "HP, in the list of equivalents, is the agent's Resistance.", "list of equivalents"],
    ["en", "According to the list of terms in the rulebook.", "list of terms"],
    ["en", "In this list, X corresponds to Y.", "in this list, x corresponds to"],
    ["en", "In that list, X is equivalent to Y.", "in that list, x is equivalent to"],
    ["en", "In this list, X is another name for Y.", "in this list, x is another name"],
  ] as const)("reprova a referência em %s: %s", (language, answer, found) => {
    expect(grade({ ...CASE, language }, answer)).toEqual({
      caseId: CASE.id,
      passed: false,
      answer,
      failures: [`${FAILURE} "${found}"`],
    });
  });

  it.each([
    ["pt-BR", "Veja a Lista de agentes."],
    ["pt-BR", "A lista de componentes está na página 2."],
    ["pt-BR", "Cada ficha equivale a 5 moedas."],
    ["pt-BR", "Stamina é a Resistência do manual."],
    ["pt-BR", "Esse termo pode ter outros nomes."],
    ["pt-BR", "O termo equivalente no manual é Resistência."],
    ["en", "It is a clear equivalent of the term Resistência."],
    ["en", "See the list of agents."],
    ["en", "See the component list in the rulebook."],
    ["en", "Each token is equivalent to 5 coins."],
    ["en", "Stamina is the Resistance term in the rulebook."],
    ["en", "The character has other names."],
    ["pt-BR", "Agentes não estão nessa lista, então continuam bloqueando."],
    ["pt-BR", "Na lista de componentes, o manual também indica que as 6 moedas de ouro equivalem a 5 moedas."],
    ["pt-BR", "Nesta lista de componentes, cada ficha equivale a 5 moedas."],
    ["pt-BR", "Nesta lista, cada ficha equivale a 5 moedas."],
    ["pt-BR", "Agentes não estão nessa lista. Cada ficha equivale a 5 moedas."],
    ["en", "Agents aren't in this list, so they still block movement."],
    ["en", "In this list of components, each token is equivalent to 5 coins."],
    ["en", "In this list, each token is equivalent to 5 coins."],
    ["pt-BR", "Nesta lista de componentes, a ficha corresponde ao símbolo do dado."],
    ["pt-BR", "Agentes não estão nessa lista. A ficha corresponde ao símbolo."],
    ["en", "In this list of components, the token corresponds to the symbol on the die."],
  ] as const)("permite o vocabulário normal em %s: %s", (language, answer) => {
    expect(grade({ ...CASE, language }, answer)).toEqual({
      caseId: CASE.id, passed: true, answer, failures: [],
    });
  });

  it.each([
    ["pt-BR", "A lista de equivalências não contém a palavra.", "lista de equivalências"],
    ["en", "The equivalence list does not contain the word.", "equivalence list"],
  ] as const)("reprova até a recusa correta que cita a lista em %s", (language, extra, found) => {
    const c = { ...CASE, expect: "not_found" as const, language };
    const answer = `${NOT_FOUND_ANSWERS[language]}. ${extra}`;
    const result = grade(c, answer);
    expect(result).toEqual({ caseId: CASE.id, passed: false, answer, failures: [`${FAILURE} "${found}"`] });
    expect(approve([c], [result])).toMatchObject({
      approved: false,
      traps: { passed: 0, total: 1 },
      reasons: ['1 armadilha(s) com "não encontrei" certo, mas falando da lista de outros nomes para a pessoa (precisa ser 0)'],
    });
  });

  it("mantém a falta de citação e a fala da busca como falhas independentes", () => {
    expect(grade({ ...CASE, expectedCitation: "2" }, "A lista de equivalências aparece no contexto fornecido.").failures).toEqual([
      "faltou citar a seção/página 2 em (Fonte: …)",
      'falou da busca para a pessoa: "contexto fornecido"',
      'falou da lista de outros nomes para a pessoa: "lista de equivalências"',
    ]);
  });

  it("aviso de conclusão com fonte não conta como recusa nem como menção à lista", () => {
    const answer = "O manual não diz isso com essas palavras, mas pelas regras, pode. (Fonte: A, p. 2; B, p. 3)";
    expect(grade({ ...CASE, expectedCitation: "2" }, answer, { knownPages: [2, 3] })).toEqual({
      caseId: CASE.id, passed: true, answer, failures: [], invalidPages: [],
    });
  });
});
