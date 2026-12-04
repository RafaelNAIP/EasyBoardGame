import { describe, expect, it } from "vitest";
import { buildGameCases } from "../../evals/game-cases";
import { GabaritoError } from "../../evals/gabarito-file";
import { STANDARD_TRAPS } from "../../evals/standard-cases";

// Gathers, for one game: standard questions (meta.json + glossary) + the game's gabarito.json,
// and the manual's pages so grade() catches made-up pages.

const META = JSON.stringify({ id: "azul", name: "Azul", manualVersion: "1", language: "pt-BR" });
const CLEAN = [
  "## Glossário de símbolos",
  "- **[moeda]**: círculo dourado. Paga cartas. (p. 1)",
  "",
  "<!-- p. 1 -->",
  "# Azul",
  "Receba 3 [moeda].",
  "<!-- p. 2 -->",
  "Fim.",
].join("\n");
const GABARITO = JSON.stringify({
  casos: [
    { id: "a1", question: "Quantas moedas?", mode: "consulta", expect: "answer", mustInclude: ["3"] },
    { id: "n1", question: "Tem expansão?", mode: "consulta", expect: "not_found" },
  ],
});

describe("buildGameCases", () => {
  it("padrão + gabarito do jogo, nessa ordem, e as páginas do manual", () => {
    const r = buildGameCases({ gameId: "azul", metaJson: META, cleanMd: CLEAN, gabaritoJson: GABARITO });
    expect(r.knownPages).toEqual([1, 2]);
    expect(r.cases.map((c) => c.id)).toEqual([
      "azul-padrao-vitoria",
      "azul-padrao-preparacao",
      "azul-padrao-icone-moeda",
      ...STANDARD_TRAPS.map((t) => `azul-padrao-armadilha-${t.key}`),
      "azul-a1",
      "azul-n1",
    ]);
  });

  it("sem gabarito.json → só as perguntas padrão", () => {
    const r = buildGameCases({ gameId: "azul", metaJson: META, cleanMd: CLEAN });
    expect(r.cases.every((c) => c.id.startsWith("azul-padrao-"))).toBe(true);
    expect(r.cases).toHaveLength(3 + STANDARD_TRAPS.length);
  });

  it("gabarito.json inválido → GabaritoError (não roda pela metade)", () => {
    expect(() =>
      buildGameCases({ gameId: "azul", metaJson: META, cleanMd: CLEAN, gabaritoJson: "{" }),
    ).toThrow(GabaritoError);
  });

  it("manual com erro no validador → lança com os erros (não gasta tokens à toa)", () => {
    expect(() =>
      buildGameCases({ gameId: "azul", metaJson: META, cleanMd: `${CLEAN}\nUse [dinheiro].` }),
    ).toThrow(/npm run validar azul.*\[dinheiro\]/s);
  });

  it("id do gabarito igual a um id padrão → erro de id repetido", () => {
    const clash = JSON.stringify({
      casos: [
        { id: "padrao-vitoria", question: "?", mode: "consulta", expect: "answer" },
        { id: "n1", question: "?", mode: "consulta", expect: "not_found" },
      ],
    });
    expect(() =>
      buildGameCases({ gameId: "azul", metaJson: META, cleanMd: CLEAN, gabaritoJson: clash }),
    ).toThrow(/azul-padrao-vitoria.*repetido/);
  });
});

describe("buildGameCases · inglês (Fase L)", () => {
  it("english: true → perguntas padrão em português e em inglês, depois o gabarito", () => {
    const pt = buildGameCases({ gameId: "azul", metaJson: META, cleanMd: CLEAN, gabaritoJson: GABARITO });
    const both = buildGameCases({ gameId: "azul", metaJson: META, cleanMd: CLEAN, gabaritoJson: GABARITO, english: true });
    const enCases = both.cases.filter((c) => c.language === "en");
    expect(enCases.length).toBeGreaterThan(0);
    expect(both.cases.length).toBe(pt.cases.length + enCases.length);
    expect(both.cases.slice(-2).map((c) => c.id)).toEqual(["azul-a1", "azul-n1"]);
  });
});
