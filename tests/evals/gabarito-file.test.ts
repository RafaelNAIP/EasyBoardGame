import { describe, expect, it } from "vitest";
import { GabaritoError, parseGabarito } from "../../evals/gabarito-file";

// manuais/<id>/gabarito.json: a game's test questions, in JSON, so outside contributors
// don't need to touch TypeScript. The gameId comes from the folder, not the file.

const answer = (id: string) => ({
  id,
  question: `Pergunta ${id}?`,
  mode: "consulta",
  expect: "answer",
  mustInclude: ["3"],
  expectedCitation: "2",
});
const notFound = (id: string) => ({ id, question: `Fora ${id}?`, mode: "consulta", expect: "not_found" });

const VALID = { casos: [answer("a1"), answer("a2"), notFound("n1")] };

function parse(json: unknown) {
  return parseGabarito("azul", typeof json === "string" ? json : JSON.stringify(json));
}

describe("parseGabarito · válido", () => {
  it("devolve os casos com o gameId da pasta e o id prefixado pelo jogo", () => {
    expect(parse(VALID)).toEqual([
      {
        id: "azul-a1",
        gameId: "azul",
        question: "Pergunta a1?",
        mode: "consulta",
        expect: "answer",
        mustInclude: ["3"],
        expectedCitation: "2",
      },
      {
        id: "azul-a2",
        gameId: "azul",
        question: "Pergunta a2?",
        mode: "consulta",
        expect: "answer",
        mustInclude: ["3"],
        expectedCitation: "2",
      },
      { id: "azul-n1", gameId: "azul", question: "Fora n1?", mode: "consulta", expect: "not_found" },
    ]);
  });

  it("aceita modo ensino, mustNotInclude e várias páginas possíveis", () => {
    const c = { ...answer("e1"), mode: "ensino", mustNotInclude: ["5"], expectedCitation: ["7", "17"] };
    const [first] = parse({ casos: [c, notFound("n1"), notFound("n2")] });
    expect(first).toMatchObject({ mode: "ensino", mustNotInclude: ["5"], expectedCitation: ["7", "17"] });
  });
});

describe("parseGabarito · inválido (erro claro)", () => {
  it("JSON quebrado", () => {
    expect(() => parse("{ casos: ")).toThrow(GabaritoError);
    expect(() => parse("{ casos: ")).toThrow(/gabarito\.json.*JSON/);
  });

  it("sem casos", () => {
    expect(() => parse({ casos: [] })).toThrow(/pelo menos 1/);
    expect(() => parse({})).toThrow(/casos/);
  });

  it("caso sem pergunta cita o caso e o campo", () => {
    const bad = { casos: [{ ...answer("a1"), question: "" }, notFound("n1")] };
    expect(() => parse(bad)).toThrow(/casos\.0\.question/);
  });

  it.each([
    ["mode", { ...answer("a1"), mode: "rapido" }],
    ["expect", { ...answer("a1"), expect: "talvez" }],
    ["id", { ...answer("a1"), id: "Com Espaço" }],
  ])("valor inválido em %s", (field, c) => {
    expect(() => parse({ casos: [c, notFound("n1")] })).toThrow(new RegExp(`casos\\.0\\.${field}`));
  });

  it("campo com erro de digitação (mustIncude) não é ignorado em silêncio", () => {
    const { mustInclude: _m, ...rest } = answer("a1");
    const typo = { ...rest, mustIncude: ["3"] };
    expect(() => parse({ casos: [typo, notFound("n1")] })).toThrow(/casos\.0.*mustIncude/);
  });

  it("id repetido", () => {
    expect(() => parse({ casos: [answer("a1"), answer("a1"), notFound("n1")] })).toThrow(/"a1".*repetido/);
  });

  it("caso not_found não pode exigir termos nem página", () => {
    const bad = { casos: [answer("a1"), { ...notFound("n1"), mustInclude: ["x"] }] };
    expect(() => parse(bad)).toThrow(/n1.*not_found/);
    const bad2 = { casos: [answer("a1"), { ...notFound("n1"), expectedCitation: "2" }] };
    expect(() => parse(bad2)).toThrow(/n1.*not_found/);
  });

  it("menos de 1/3 dos casos como not_found", () => {
    const bad = { casos: [answer("a1"), answer("a2"), answer("a3"), notFound("n1")] };
    expect(() => parse(bad)).toThrow(/1\/3/);
  });

  it("exatamente 1/3 como not_found é aceito", () => {
    expect(parse(VALID)).toHaveLength(3);
  });
});

describe("parseGabarito · idioma do caso (Fase L)", () => {
  const file = (language: unknown) =>
    JSON.stringify({
      casos: [
        { id: "e1", question: "Can I trade?", mode: "consulta", expect: "not_found", language },
        { id: "e2", question: "Posso trocar?", mode: "consulta", expect: "not_found" },
      ],
    });

  it("aceita language 'en' e 'pt-BR'; sem language fica sem", () => {
    expect(parseGabarito("azul", file("en")).map((c) => c.language)).toEqual(["en", undefined]);
    expect(parseGabarito("azul", file("pt-BR"))[0]!.language).toBe("pt-BR");
  });

  it("idioma que o bot não avalia → erro", () => {
    expect(() => parseGabarito("azul", file("fr"))).toThrow(GabaritoError);
  });
});

describe("parseGabarito · caso de conversa", () => {
  const before = [{ question: "Como vence com 2?", answer: "Com 40 pontos." }];

  it("aceita as perguntas e respostas anteriores em before", () => {
    expect(parse({ casos: [{ ...answer("c1"), before }, notFound("n1")] })[0]!.before).toEqual(before);
  });

  it.each([
    ["lista vazia", []],
    ["sem resposta", [{ question: "Como vence?" }]],
    ["pergunta em branco", [{ question: " ", answer: "x" }]],
    ["campo a mais", [{ question: "a", answer: "b", extra: 1 }]],
  ])("before com %s → erro que cita o campo", (_name, bad) => {
    expect(() => parse({ casos: [{ ...answer("c1"), before: bad }, notFound("n1")] })).toThrow(/casos\.0\.before/);
  });
});
