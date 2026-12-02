import { describe, expect, it } from "vitest";
import { standardCases, STANDARD_TRAPS } from "../../evals/standard-cases";
import type { GameMeta } from "@/lib/core/types";

// Perguntas padrão: geradas para todo jogo, sem ninguém escrever. Pegam as alucinações
// mais comuns (inventar regra que não está no manual, errar o número de jogadores,
// não reconhecer um ícone do glossário).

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

const byId = (cases: ReturnType<typeof standardCases>, id: string) => cases.find((c) => c.id === id);

describe("standardCases · básicas", () => {
  it("número de jogadores confere com o meta.json", () => {
    expect(byId(standardCases(META, []), "azul-padrao-jogadores")).toEqual({
      id: "azul-padrao-jogadores",
      gameId: "azul",
      question: "Quantos jogadores podem jogar?",
      mode: "consulta",
      expect: "answer",
      mustInclude: ["2", "4"],
    });
  });

  it("mínimo igual ao máximo → um número só", () => {
    const c = byId(standardCases({ ...META, minPlayers: 2, maxPlayers: 2 }, []), "azul-padrao-jogadores");
    expect(c?.mustInclude).toEqual(["2"]);
  });

  it("sem número de jogadores no meta.json → sem essa pergunta", () => {
    const { minPlayers: _a, maxPlayers: _b, ...rest } = META;
    expect(byId(standardCases(rest, []), "azul-padrao-jogadores")).toBeUndefined();
    expect(byId(standardCases({ ...rest, minPlayers: 2 }, []), "azul-padrao-jogadores")).toBeUndefined();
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

  it("a expansão inventada usa o nome do jogo", () => {
    const t = byId(standardCases(META, []), "azul-padrao-armadilha-expansao");
    expect(t?.question).toContain("Azul");
  });
});

describe("standardCases · conjunto", () => {
  it("ids únicos, todos com o prefixo do jogo", () => {
    const cases = standardCases(META, ENTRIES);
    const ids = cases.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => id.startsWith("azul-padrao-"))).toBe(true);
    // 3 básicas + 3 ícones + armadilhas
    expect(cases).toHaveLength(3 + 3 + STANDARD_TRAPS.length);
  });
});
