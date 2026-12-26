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

describe("grade · página citada precisa existir no manual (A3)", () => {
  const KNOWN = { knownPages: [1, 2, 3, 7, 17] };

  it("página que existe → invalidPages vazio", () => {
    expect(grade(ANSWER, GOOD, KNOWN)).toMatchObject({ passed: true, invalidPages: [] });
  });

  it("página inventada → reprova e lista a página", () => {
    const r = grade(ANSWER, GOOD.replace("p. 2)", "p. 2; 9. Extra, p. 41)"), KNOWN);
    expect(r.passed).toBe(false);
    expect(r.invalidPages).toEqual([41]);
    expect(r.failures).toEqual(["citou página que não existe no manual: 41"]);
  });

  it("várias páginas numa fonte só (p. 7 e 17, pp. 2–3, p. 7, 99)", () => {
    const c = { ...ANSWER, expectedCitation: undefined, mustInclude: [], mustNotInclude: [] };
    expect(grade(c, "x (Fonte: Mover-se, p. 7 e 17)", KNOWN).invalidPages).toEqual([]);
    expect(grade(c, "x (Fonte: Preparação, pp. 2–3)", KNOWN).invalidPages).toEqual([]);
    expect(grade(c, "x (Fonte: Mover-se, p. 7, 99)", KNOWN).invalidPages).toEqual([99]);
  });

  it("número de seção não é página: '12. Turno' sem 'p.' não conta", () => {
    const c = { ...ANSWER, expectedCitation: undefined, mustInclude: [], mustNotInclude: [] };
    expect(grade(c, "x (Fonte: 12. Turno, p. 3)", KNOWN).invalidPages).toEqual([]);
  });

  it("página fora de (Fonte: …) não é conferida", () => {
    const c = { ...ANSWER, expectedCitation: undefined, mustInclude: [], mustNotInclude: [] };
    expect(grade(c, "Veja a p. 99 do livro. (Fonte: 2. Preparação, p. 2)", KNOWN).invalidPages).toEqual([]);
  });

  it("vale também para not_found: recusa com página inventada reprova", () => {
    const r = grade(NOT_FOUND, `${NOT_FOUND_ANSWER}. (Fonte: Expansão, p. 50)`, KNOWN);
    expect(r.passed).toBe(false);
    expect(r.invalidPages).toEqual([50]);
  });

  it("repete a página uma vez só, em ordem", () => {
    const c = { ...ANSWER, expectedCitation: undefined, mustInclude: [], mustNotInclude: [] };
    expect(grade(c, "(Fonte: a, p. 90) e (Fonte: b, p. 50; c, p. 90)", KNOWN).invalidPages).toEqual([50, 90]);
  });

  it("sem knownPages, não confere página (compatível com o gabarito antigo)", () => {
    const r = grade(ANSWER, GOOD.replace("p. 2)", "p. 2; 9. Extra, p. 41)"));
    expect(r.passed).toBe(true);
    expect(r).not.toHaveProperty("invalidPages");
  });
});

describe("grade · expectedCitation com várias opções (A3)", () => {
  const c: EvalCase = { ...ANSWER, mustInclude: [], mustNotInclude: [], expectedCitation: ["7", "17"] };

  it("cita qualquer uma das páginas → passa", () => {
    expect(grade(c, "x (Fonte: Glossário, p. 17)").passed).toBe(true);
    expect(grade(c, "x (Fonte: Glossário, p. 7)").passed).toBe(true);
  });

  it("cita outra página → falha listando as opções", () => {
    const r = grade(c, "x (Fonte: Glossário, p. 8)");
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual(["faltou citar a seção/página 7 ou 17 em (Fonte: …)"]);
  });
});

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

// Phase L: a case can be in English (the question's language). "Not found" must come in the
// case's language, and English citations "(Source: …)" count like "(Fonte: …)".
describe("grade · casos em inglês", () => {
  const EN_NOT_FOUND: EvalCase = { ...NOT_FOUND, id: "nf-en", question: "Can I trade cards?", language: "en" };
  const EN_ANSWER: EvalCase = {
    ...ANSWER,
    id: "ans-en",
    question: "How many coins do you start with?",
    language: "en",
    mustInclude: ["3"],
    mustNotInclude: ["5 coins"],
  };

  it("não encontrado em inglês → aprova com a frase em inglês no início", () => {
    expect(grade(EN_NOT_FOUND, "**I couldn't find this in the rulebook.** The closest is 3. Turn.").passed).toBe(true);
  });

  it("caso em inglês respondido com a frase em português → reprova (idioma errado)", () => {
    const r = grade(EN_NOT_FOUND, `${NOT_FOUND_ANSWER}.`);
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual([`esperava "I couldn't find this in the rulebook" no início da resposta`]);
  });

  it("caso em português continua exigindo a frase em português", () => {
    expect(grade(NOT_FOUND, "I couldn't find this in the rulebook.").passed).toBe(false);
  });

  it("resposta em inglês com (Source: …) cita a seção e a página", () => {
    const r = grade(EN_ANSWER, "Each player starts with **3 coins**. (Source: 2. Setup, p. 2)", { knownPages: [2] });
    expect(r).toMatchObject({ passed: true, invalidPages: [] });
  });

  it("recusa em inglês para regra que existe → reprova", () => {
    const r = grade(EN_ANSWER, "I couldn't find this in the rulebook. (Source: 2. Setup, p. 2)");
    expect(r.failures).toContain(`respondeu "I couldn't find this in the rulebook" para uma regra que existe no manual`);
  });

  it("página inventada em (Source: …) também reprova", () => {
    const r = grade(EN_ANSWER, "3 coins. (Source: 2. Setup, p. 2; 9. Extra, p. 41)", { knownPages: [2] });
    expect(r.invalidPages).toEqual([41]);
  });
});

// Phase L: an answer must come in the case's language (the bot answers in the question's language).
describe("grade · idioma da resposta", () => {
  const EN_ANSWER: EvalCase = { ...ANSWER, id: "ans-en", language: "en", mustInclude: ["3"], mustNotInclude: [] };

  it("caso em inglês respondido em português → reprova", () => {
    const r = grade(EN_ANSWER, GOOD);
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual(["respondeu em português, mas a pergunta era em inglês"]);
  });

  it("caso em português respondido em inglês → reprova", () => {
    const r = grade(ANSWER, "Each player starts with **3 moedas** from the Banco. (Source: 2. Preparação, p. 2)");
    expect(r.failures).toEqual(["respondeu em inglês, mas a pergunta era em português"]);
  });

  it("caso em inglês respondido em inglês, citando títulos em português → aprova", () => {
    const r = grade(EN_ANSWER, "Each player starts with **3 coins** from the bank. (Source: 2. Preparação, p. 2)");
    expect(r).toMatchObject({ passed: true, failures: [] });
  });

  it("resposta curta demais para saber o idioma → não reprova por idioma", () => {
    expect(grade(EN_ANSWER, "3 (Source: 2. Preparação, p. 2)").passed).toBe(true);
  });

  it("not_found não passa pela checagem de idioma (a frase já diz o idioma)", () => {
    const r = grade(NOT_FOUND, `${NOT_FOUND_ANSWER}. The closest section is the one about the turn, and you can check it.`);
    expect(r.failures).toEqual([]);
  });
});

// Phase R: in RAG mode the model sometimes says "o trecho que tenho não menciona…". The person only
// knows the manual, so talking about what the retrieval handed over fails any answer. Plain
// "trecho" stays allowed: "o trecho mais próximo é a seção 4" is ordinary Portuguese for a passage
// of the manual (the full_context run of 2026-12-08 said exactly that). Approved by the user on
// 2026-12-08 ("fechar a parte R"). Neither manual uses these words.
describe("grade · resposta não fala da busca (Fase R)", () => {
  it("resposta certa que fala do 'trecho que tenho' → reprova com o trecho da frase", () => {
    const r = grade(ANSWER, `${GOOD} O trecho que tenho não fala de empate.`);
    expect(r.passed).toBe(false);
    expect(r.failures).toEqual(['falou da busca para a pessoa: "trecho que tenho"']);
  });

  it("'não encontrei' certo que fala dos 'trechos disponíveis' também reprova", () => {
    const r = grade(NOT_FOUND, `${NOT_FOUND_ANSWER}. Os trechos disponíveis não falam disso.`);
    expect(r.failures).toEqual(['falou da busca para a pessoa: "trechos disponíveis"']);
  });

  it.each([
    ["Os trechos do manual que tenho aqui não cobrem isso.", "trechos do manual que tenho"],
    ["O trecho que li não diz.", "trecho que li"],
    ["Nos trechos que encontrei, nada.", "trechos que encontrei"],
    ["No contexto fornecido não há isso.", "contexto fornecido"],
    ["The excerpts I have agree.", "excerpts i have"],
    ["The provided context does not say.", "provided context"],
  ])("outras formas também contam, sem diferença de maiúsculas: %s", (extra, found) => {
    expect(grade(ANSWER, `${GOOD} ${extra}`).failures).toEqual([`falou da busca para a pessoa: "${found}"`]);
  });

  it.each([
    "O trecho mais próximo é a seção 4.",
    "O manual não menciona isso em nenhum trecho.",
    "Rule excerpted from the rulebook.",
    "No contexto do jogo, isso vale.",
  ])("'trecho' no sentido comum (parte do manual) não conta: %s", (extra) => {
    expect(grade(ANSWER, `${GOOD} ${extra}`).failures).toEqual([]);
  });

  // Stage 2 (2026-12-23): with other words the same leak passed ("o texto que tenho aqui", seen in saved runs).
  it.each([
    ["Isso não faz parte do texto que tenho.", "texto que tenho"],
    ["Não está no conteúdo que eu recebi.", "conteúdo que eu recebi"],
    ["As seções do manual que tenho não falam disso.", "seções do manual que tenho"],
    ["Nas partes que recebi, nada.", "partes que recebi"],
    ["O valor não está nas informações disponíveis para esta pergunta.", "informações disponíveis para esta pergunta"],
    ["Não consta no material disponível aqui.", "material disponível aqui"],
    ["The text I have agrees.", "text i have"],
    ["The sections I was given do not say.", "sections i was given"],
    ["Information available for this question: none.", "information available for this question"],
  ])("a mesma ideia com outras palavras também reprova: %s", (extra, found) => {
    expect(grade(ANSWER, `${GOOD} ${extra}`).failures).toEqual([`falou da busca para a pessoa: "${found}"`]);
  });

  it.each([
    "O manual que tenho é o Livro de Regras do jogo base.",
    "As ações disponíveis para um agente revelado estão na p. 15.",
    "O *Guia de missões* não está disponível aqui.",
    "A seção mais próxima que encontrei é a 4.",
    "As informações disponíveis no perfil do agente dizem isso.",
    "As cartas que tenho na mão contam.",
    "Uma parte que eu tenho de explicar é a pontuação.",
    "Actions available for this turn: two.",
  ])("frase comum não conta: %s", (extra) => {
    expect(grade(ANSWER, `${GOOD} ${extra}`).failures).toEqual([]);
  });
});

// "De dois a cinco jogadores" is right, but the gabarito asks for "2" and "5": a number written out
// in the case's language counts as the number. Approved by the user on 2026-12-26.
describe("grade · número por extenso em mustInclude", () => {
  const failures = (term: string, answer: string, language?: "en") =>
    grade({ ...ANSWER, mustInclude: [term], mustNotInclude: [], expectedCitation: undefined, language }, answer).failures;

  it.each([
    ["2", "Podem jogar de **dois** a cinco jogadores."],
    ["5", "Podem jogar de dois a **cinco** jogadores."],
    ["2", "Compre duas cartas."],
    ["3", "Valem TRÊS pontos."],
    ["10", "O limite é dez."],
    ["16", "São dezesseis fichas."],
    ["16", "São dezasseis fichas."],
    ["22", "Faz vinte e dois pontos."],
    ["50", "Faz cinquenta pontos."],
    ["2 pontos", "Vale dois pontos."],
    ["60 segundos", "Dura sessenta segundos."],
  ])("pede %j e a resposta diz %j → passa", (term, answer) => {
    expect(failures(term, answer)).toEqual([]);
  });

  it.each([
    ["2", "Podem jogar três pessoas."],
    ["2", "São doze cartas."],
    ["2", "Faz vinte e dois pontos."],
    ["20", "Faz vinte e dois pontos."],
    ["5", "Faz cento e cinco pontos."],
    ["2", "São dois mil pontos."],
    ["2 pontos", "São vinte e dois pontos."],
    ["7", "A partida é em setembro."],
    ["6", "Os reis e o resto."],
  ])("pede %j e a resposta diz %j → outro número, reprova", (term, answer) => {
    expect(failures(term, answer)).toEqual([`faltou: "${term}"`]);
  });

  it("'um' e 'uma' não contam como 1: quase sempre são artigo", () => {
    expect(failures("1", "Compre uma carta de um monte.")).toEqual(['faltou: "1"']);
  });

  it("em inglês valem as palavras em inglês", () => {
    expect(failures("2", "The game is for two to five players.", "en")).toEqual([]);
    expect(failures("22", "You score twenty-two points with this.", "en")).toEqual([]);
    expect(failures("2", "You score twenty-two points with this.", "en")).toEqual(['faltou: "2"']);
    expect(failures("1", "You take one card from the deck.", "en")).toEqual(['faltou: "1"']);
  });

  it("o número em algarismo continua valendo, e termo sem número não muda", () => {
    expect(failures("2", "Podem jogar 2 pessoas.")).toEqual([]);
    expect(failures("dois", "Podem jogar 2 pessoas.")).toEqual(['faltou: "dois"']);
  });
});
