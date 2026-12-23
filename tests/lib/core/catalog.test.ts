import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { EXAMPLE_GAME_ID, getGame, listGames, listShowcaseGames } from "@/lib/core/catalog";
import type { GameMeta } from "@/lib/core/types";
import exemplo from "@/manuais/exemplo/meta.json" with { type: "json" };
import { MemoryManualStore } from "../../helpers/memory-manual-store";

/** Builds the files of a valid game (meta.json + clean.md). */
function game(meta: object, clean = "# Manual") {
  return { "meta.json": JSON.stringify(meta), "clean.md": clean };
}

const AZUL: GameMeta = {
  id: "azul",
  name: "Azul",
  manualVersion: "1ª ed.",
  language: "pt-BR",
  description: "Azulejos",
  minPlayers: 2,
  maxPlayers: 4,
  playTimeMinutes: 45,
};
const ARVORE: GameMeta = { id: "arvore", name: "Árvore", manualVersion: "2ª ed.", language: "pt-BR" };
const ZEBRA: GameMeta = { id: "zebra", name: "Zebra", manualVersion: "1ª ed.", language: "en" };

let warn: MockInstance<typeof console.warn>;

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  warn.mockRestore();
});

describe("listGames", () => {
  it("devolve os GameMeta completos, ordenados por nome em pt-BR (acento não vai para o fim)", async () => {
    const store = new MemoryManualStore({
      zebra: game(ZEBRA),
      azul: game(AZUL),
      arvore: game(ARVORE),
    });
    // Naive sorting by character code would put "Árvore" after "Zebra".
    expect(await listGames(store)).toEqual([ARVORE, AZUL, ZEBRA]);
    expect(warn).not.toHaveBeenCalled();
  });

  it("descarta campos desconhecidos do meta.json", async () => {
    const store = new MemoryManualStore({ zebra: game({ ...ZEBRA, segredo: "x", preco: 10 }) });
    expect(await listGames(store)).toEqual([ZEBRA]);
  });

  it("devolve [] quando não há manuais", async () => {
    expect(await listGames(new MemoryManualStore({}))).toEqual([]);
  });

  it("ignora pasta sem meta.json e avisa no log com o nome da pasta", async () => {
    const store = new MemoryManualStore({
      azul: game(AZUL),
      "sem-meta": { "clean.md": "# Manual" },
    });
    expect(await listGames(store)).toEqual([AZUL]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("sem-meta");
  });

  it("ignora pasta sem clean.md (jogo sem manual não pode aparecer)", async () => {
    const store = new MemoryManualStore({
      azul: game(AZUL),
      zebra: { "meta.json": JSON.stringify(ZEBRA) },
    });
    expect(await listGames(store)).toEqual([AZUL]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("zebra");
  });

  it("ignora meta.json com JSON quebrado sem derrubar o catálogo", async () => {
    const store = new MemoryManualStore({
      azul: game(AZUL),
      zebra: { "meta.json": "{ name: Zebra", "clean.md": "# Manual" },
    });
    expect(await listGames(store)).toEqual([AZUL]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("ignora meta.json que não passa no schema (campo obrigatório faltando / tipo errado)", async () => {
    const { name: _semNome, ...semNome } = ZEBRA;
    const store = new MemoryManualStore({
      azul: game(AZUL),
      zebra: game(semNome),
      arvore: game({ ...ARVORE, minPlayers: "dois" }),
    });
    expect(await listGames(store)).toEqual([AZUL]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it("ignora meta.json cujo id difere do nome da pasta", async () => {
    const store = new MemoryManualStore({
      azul: game(AZUL),
      "outra-pasta": game(ZEBRA), // id "zebra" inside the "outra-pasta" folder
    });
    expect(await listGames(store)).toEqual([AZUL]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]?.[0])).toContain("outra-pasta");
  });

  it("propaga erro ao listar a raiz (ex.: pasta de manuais inexistente)", async () => {
    const store = new MemoryManualStore({});
    const erro = Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    vi.spyOn(store, "listGameDirs").mockRejectedValue(erro);
    await expect(listGames(store)).rejects.toBe(erro);
  });
});

// The example is a made-up manual for dev and evals: on the public site it looks like an unfinished page.
describe("listShowcaseGames (os jogos que a página inicial mostra)", () => {
  const EXEMPLO: GameMeta = { id: "exemplo", name: "Jogo de Exemplo", manualVersion: "1ª ed.", language: "pt-BR" };

  it("no site público, o Jogo de Exemplo fica de fora e os outros continuam na mesma ordem", async () => {
    const store = new MemoryManualStore({ zebra: game(ZEBRA), exemplo: game(EXEMPLO), azul: game(AZUL) });
    expect(await listShowcaseGames(store, { publicSite: true })).toEqual([AZUL, ZEBRA]);
  });

  it("fora do site público (computador, CI, E2E), o Jogo de Exemplo aparece", async () => {
    const store = new MemoryManualStore({ zebra: game(ZEBRA), exemplo: game(EXEMPLO), azul: game(AZUL) });
    expect(await listShowcaseGames(store, { publicSite: false })).toEqual([AZUL, EXEMPLO, ZEBRA]);
  });

  it("se só existe o Jogo de Exemplo, ele aparece: a página inicial nunca fica vazia por causa disto", async () => {
    const store = new MemoryManualStore({ exemplo: game(EXEMPLO) });
    expect(await listShowcaseGames(store, { publicSite: true })).toEqual([EXEMPLO]);
  });

  it("só tira pelo id exato, não por nome ou id parecido", async () => {
    const parecido: GameMeta = { ...EXEMPLO, id: "exemplo-2" };
    const store = new MemoryManualStore({ "exemplo-2": game(parecido), exemplo: game(EXEMPLO) });
    expect(await listShowcaseGames(store, { publicSite: true })).toEqual([parecido]);
  });

  it("o id é o do manual de exemplo do projeto", () => {
    expect(EXAMPLE_GAME_ID).toBe(exemplo.id);
  });
});

describe("getGame", () => {
  const store = () =>
    new MemoryManualStore({
      azul: game(AZUL),
      zebra: game(ZEBRA),
      "sem-clean": { "meta.json": JSON.stringify({ ...ZEBRA, id: "sem-clean" }) },
      "id-trocado": game(AZUL),
      quebrado: { "meta.json": "nao é json", "clean.md": "# M" },
    });

  it("devolve o GameMeta do jogo pedido (e não o de outro)", async () => {
    expect(await getGame(store(), "azul")).toEqual(AZUL);
    expect(await getGame(store(), "zebra")).toEqual(ZEBRA);
  });

  it("devolve null para jogo inexistente", async () => {
    expect(await getGame(store(), "nao-existe")).toBeNull();
  });

  it("devolve null para jogo sem clean.md, com id trocado ou meta.json quebrado", async () => {
    const s = store();
    expect(await getGame(s, "sem-clean")).toBeNull();
    expect(await getGame(s, "id-trocado")).toBeNull();
    expect(await getGame(s, "quebrado")).toBeNull();
  });

  it("devolve null para gameId que não é slug, sem nem tocar no store", async () => {
    const s = store();
    const exists = vi.spyOn(s, "exists");
    const readFile = vi.spyOn(s, "readFile");
    for (const bad of ["../x", "Azul", "", "a/b", "azul "]) {
      expect(await getGame(s, bad)).toBeNull();
    }
    expect(exists).not.toHaveBeenCalled();
    expect(readFile).not.toHaveBeenCalled();
  });

  it("não lista o catálogo inteiro para buscar um jogo", async () => {
    const s = store();
    const list = vi.spyOn(s, "listGameDirs");
    await getGame(s, "azul");
    expect(list).not.toHaveBeenCalled();
  });
});

describe("tema do jogo (V5): passa no AA ou o jogo usa o tema base", () => {
  const verde = { background: "#0f2a1d", card: "#1a3d2b" };
  const ilegivel = { primary: "#8a4b0f" };
  const store = () =>
    new MemoryManualStore({
      azul: game({ ...AZUL, theme: verde }),
      arvore: game({ ...ARVORE, theme: ilegivel }),
    });

  it("tema que passa: o jogo vem com ele", async () => {
    const games = await listGames(store());
    expect(games.find((g) => g.id === "azul")?.theme).toEqual(verde);
    expect((await getGame(store(), "azul"))?.theme).toEqual(verde);
  });

  it("tema que não passa: o jogo continua no catálogo, sem o tema, e o log diz por quê", async () => {
    const games = await listGames(store());
    const arvore = games.find((g) => g.id === "arvore");
    expect(arvore).toEqual(ARVORE);
    expect(arvore).not.toHaveProperty("theme");
    expect(warn).toHaveBeenCalledWith(
      '[catalog] tema do jogo "arvore" ignorado (contraste abaixo do AA): primary-foreground sobre primary 2.36 < 4.5, primary sobre background 2.68 < 4.5, primary sobre card 1.71 < 3, primary sobre card 1.71 < 4.5',
    );
  });

  it("getGame também descarta o tema que não passa", async () => {
    expect(await getGame(store(), "arvore")).toEqual(ARVORE);
  });
});
