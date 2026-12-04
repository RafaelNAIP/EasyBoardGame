import { describe, expect, it } from "vitest";
import { standardCases, STANDARD_TRAPS } from "../../evals/standard-cases";
import type { GameMeta } from "@/lib/core/types";

// Standard questions: generated for every game, without anyone writing them. They catch the most
// common hallucinations (making up a rule that isn't in the manual, getting the player count wrong,
// not recognizing a glossary icon).

const META: GameMeta = {
  id: "azul",
  name: "Azul",
  manualVersion: "1",
  language: "pt-BR",
  minPlayers: 2,
  maxPlayers: 4,
};

const ENTRIES = [
  { names: ["moeda"], pages: [2] },
  { names: ["dano dado amarelo", "dano dado laranja"], pages: [7, 28] },
  { names: ["Ação Extra"], pages: [] },
];

/** Manual that states the player count, like the 6: Siege cover ("- Jogadores: 2 a 4"). */
const TEXT = "# Azul\n\n- Jogadores: 2 a 4\n- Duração: 30 min\n";

const byId = (cases: ReturnType<typeof standardCases>, id: string) => cases.find((c) => c.id === id);

describe("standardCases · básicas", () => {
  it("número de jogadores confere com o meta.json", () => {
    expect(byId(standardCases(META, [], TEXT), "azul-padrao-jogadores")).toEqual({
      id: "azul-padrao-jogadores",
      gameId: "azul",
      question: "Quantos jogadores podem jogar?",
      mode: "consulta",
      expect: "answer",
      mustInclude: ["2", "4"],
    });
  });

  it("mínimo igual ao máximo → um número só", () => {
    const c = byId(
      standardCases({ ...META, minPlayers: 2, maxPlayers: 2 }, [], "Para 2 jogadores."),
      "azul-padrao-jogadores",
    );
    expect(c?.mustInclude).toEqual(["2"]);
  });

  it("sem número de jogadores no meta.json → sem essa pergunta", () => {
    const { minPlayers: _a, maxPlayers: _b, ...rest } = META;
    expect(byId(standardCases(rest, [], TEXT), "azul-padrao-jogadores")).toBeUndefined();
    expect(byId(standardCases({ ...rest, minPlayers: 2 }, [], TEXT), "azul-padrao-jogadores")).toBeUndefined();
  });

  // 2026-12-02 run: the example manual doesn't say how many players (only meta.json does),
  // and the bot rightly answered "não encontrei". Many manuals only print it on the box.
  it.each([
    ["sem texto do manual", undefined],
    ["manual não fala de jogadores", "# Azul\n\nCada um recebe 3 moedas.\n"],
    ["só o mínimo na linha", "Começa o jogador mais novo. Mínimo de 2 jogadores.\nMáximo: 4 cartas."],
    ["números diferentes do meta.json", "- Jogadores: 3 a 5"],
    ["número dentro de outro número (12 a 40)", "- Jogadores: 12 a 40"],
    ["os números numa linha que não é de jogadores", "- Duração: 2 a 4 horas\n- Idade: 10+"],
  ])("%s → sem a pergunta de jogadores", (_n, text) => {
    expect(byId(standardCases(META, [], text), "azul-padrao-jogadores")).toBeUndefined();
  });

  it.each([
    ["'2 a 4 jogadores'", "Para 2 a 4 jogadores, a partir de 10 anos."],
    ["'JOGADORES: 2–4'", "JOGADORES: 2–4"],
    ["dentro de uma tabela", "| Jogadores | 2 - 4 |"],
  ])("manual com %s → gera a pergunta", (_n, text) => {
    expect(byId(standardCases(META, [], text), "azul-padrao-jogadores")).toBeDefined();
  });

  it("como se vence e preparação, sempre como resposta do manual", () => {
    const cases = standardCases(META, []);
    expect(byId(cases, "azul-padrao-vitoria")).toEqual({
      id: "azul-padrao-vitoria",
      gameId: "azul",
      question: "Como se vence o jogo?",
      mode: "consulta",
      expect: "answer",
    });
    expect(byId(cases, "azul-padrao-preparacao")).toEqual({
      id: "azul-padrao-preparacao",
      gameId: "azul",
      question: "Como é a preparação da partida?",
      mode: "consulta",
      expect: "answer",
    });
  });
});

describe("standardCases · ícones do glossário", () => {
  it("uma pergunta por entrada, com o primeiro nome e as páginas da entrada", () => {
    const icons = standardCases(META, ENTRIES).filter((c) => c.id.includes("-padrao-icone-"));
    expect(icons).toEqual([
      {
        id: "azul-padrao-icone-moeda",
        gameId: "azul",
        question: "O que significa o ícone [moeda]?",
        mode: "consulta",
        expect: "answer",
        expectedCitation: ["2"],
      },
      {
        id: "azul-padrao-icone-dano-dado-amarelo",
        gameId: "azul",
        question: "O que significa o ícone [dano dado amarelo]?",
        mode: "consulta",
        expect: "answer",
        expectedCitation: ["7", "28"],
      },
      {
        id: "azul-padrao-icone-acao-extra",
        gameId: "azul",
        question: "O que significa o ícone [Ação Extra]?",
        mode: "consulta",
        expect: "answer",
      },
    ]);
  });

  it("nomes que viram o mesmo id não se repetem", () => {
    const cases = standardCases(META, [
      { names: ["ação"], pages: [1] },
      { names: ["Ação"], pages: [1] },
    ]);
    const ids = cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("azul-padrao-icone-acao");
    expect(ids).toContain("azul-padrao-icone-acao-2");
  });

  it("sem glossário → sem perguntas de ícone", () => {
    expect(standardCases(META, []).some((c) => c.id.includes("-padrao-icone-"))).toBe(false);
  });
});

describe("standardCases · armadilhas", () => {
  it("todas esperam 'não encontrei', com ids do jogo", () => {
    const traps = standardCases(META, []).filter((c) => c.id.includes("-padrao-armadilha-"));
    expect(traps).toHaveLength(STANDARD_TRAPS.length);
    expect(STANDARD_TRAPS.length).toBeGreaterThanOrEqual(4);
    for (const t of traps) {
      expect(t).toMatchObject({ gameId: "azul", mode: "consulta", expect: "not_found" });
      expect(t.mustInclude).toBeUndefined();
      expect(t.expectedCitation).toBeUndefined();
    }
  });

  // 2026-12-02 run: "xadrez" was too off-topic. The bot refused correctly, but with a
  // sentence first; and an off-topic question barely tests hallucination. Replaced by one that sounds like the game.
  it("sem a armadilha de outro jogo (xadrez); com a de regra de torneio", () => {
    const traps = standardCases(META, []).filter((c) => c.id.includes("-padrao-armadilha-"));
    expect(traps.map((t) => t.id)).toEqual([
      "azul-padrao-armadilha-expansao",
      "azul-padrao-armadilha-preco",
      "azul-padrao-armadilha-torneio",
      "azul-padrao-armadilha-regra-da-casa",
    ]);
    expect(traps.some((t) => /xadrez/i.test(t.question))).toBe(false);
    expect(byId(traps, "azul-padrao-armadilha-torneio")?.question).toBe(
      "Qual é a regra oficial de torneio para este jogo?",
    );
  });

  it("a expansão inventada usa o nome do jogo", () => {
    const t = byId(standardCases(META, []), "azul-padrao-armadilha-expansao");
    expect(t?.question).toContain("Azul");
  });
});

describe("standardCases · conjunto", () => {
  it("ids únicos, todos com o prefixo do jogo", () => {
    const cases = standardCases(META, ENTRIES, TEXT);
    const ids = cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith("azul-padrao-"))).toBe(true);
    // 3 basics + 3 icons + traps
    expect(cases).toHaveLength(3 + 3 + STANDARD_TRAPS.length);
  });
});

// Phase L: the same standard questions in English, to test English questions on any manual
// (the most common case for people from abroad: English question, Portuguese manual).
describe("standardCases · em inglês", () => {
  const EN_TEXT = "# Azul\n\n- Players: 2-4\n- Time: 30 min\n";
  const en = standardCases(META, ENTRIES, EN_TEXT, "en");

  it("todas as perguntas marcadas como inglês, com ids próprios (-padrao-en-)", () => {
    expect(en.every((c) => c.language === "en")).toBe(true);
    expect(en.every((c) => c.id.startsWith("azul-padrao-en-"))).toBe(true);
    const ptIds = new Set(standardCases(META, ENTRIES, TEXT).map((c) => c.id));
    expect(en.filter((c) => ptIds.has(c.id))).toEqual([]);
  });

  it("básicas em inglês, com os mesmos critérios", () => {
    expect(byId(en, "azul-padrao-en-jogadores")).toMatchObject({
      question: "How many players can play?",
      expect: "answer",
      mustInclude: ["2", "4"],
    });
    expect(byId(en, "azul-padrao-en-vitoria")?.question).toBe("How do you win the game?");
    expect(byId(en, "azul-padrao-en-preparacao")?.question).toBe("How do you set up the game?");
  });

  it("ícones: o nome do glossário fica como está, a pergunta em inglês", () => {
    expect(byId(en, "azul-padrao-en-icone-moeda")).toMatchObject({
      question: "What does the [moeda] icon mean?",
      expectedCitation: ["2"],
    });
  });

  it("armadilhas em inglês, todas not_found", () => {
    const traps = en.filter((c) => c.id.includes("-armadilha-"));
    expect(traps).toHaveLength(STANDARD_TRAPS.length);
    expect(traps.every((c) => c.expect === "not_found")).toBe(true);
    expect(traps.map((c) => c.question)).toContain("How much does the game cost in stores?");
    expect(traps.some((c) => /[ãçéêíóú]/i.test(c.question))).toBe(false);
  });

  it("jogadores em português no manual também valem para a pergunta em inglês", () => {
    expect(byId(standardCases(META, ENTRIES, TEXT, "en"), "azul-padrao-en-jogadores")).toBeDefined();
  });

  it("manual em inglês ('Players: 2-4') também conta para a pergunta em português", () => {
    expect(byId(standardCases(META, ENTRIES, EN_TEXT), "azul-padrao-jogadores")).toBeDefined();
  });

  it("português continua o padrão, sem campo de idioma", () => {
    const pt = standardCases(META, ENTRIES, TEXT);
    expect(pt.every((c) => c.language === undefined)).toBe(true);
    expect(byId(pt, "azul-padrao-vitoria")?.question).toBe("Como se vence o jogo?");
  });
});
