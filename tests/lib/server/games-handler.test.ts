import { describe, expect, it, vi } from "vitest";
import { handleGames } from "@/lib/server/games-handler";
import type { GameMeta } from "@/lib/core/types";
import { FRIENDLY_ERRORS, friendlyErrors } from "@/lib/llm/friendly-errors";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// Phase D: the Android app reads the catalog as JSON. Only the public fields of each meta.json
// go out (a closed list), never the manual; the same order as the site's catalog.

const AZUL: GameMeta = {
  id: "azul",
  name: "Azul",
  manualVersion: "2ª ed.",
  language: "pt-BR",
  description: "Azulejos.",
  minPlayers: 2,
  maxPlayers: 4,
  playTimeMinutes: 45,
  publisher: "Next Move",
  license: "local",
};
const CATAN: GameMeta = { id: "catan", name: "Catan", manualVersion: "5ª ed.", language: "pt-BR" };

const game = (meta: unknown) => ({ "meta.json": JSON.stringify(meta), "clean.md": "# Manual secreto\nTexto da editora." });

describe("handleGames · GET /api/jogos (app Android)", () => {
  it("lista os jogos em ordem de nome, só com os campos públicos", async () => {
    const store = new MemoryManualStore({ catan: game(CATAN), azul: game(AZUL) });
    const res = await handleGames(store);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      games: [
        {
          id: "azul",
          name: "Azul",
          manualVersion: "2ª ed.",
          language: "pt-BR",
          description: "Azulejos.",
          minPlayers: 2,
          maxPlayers: 4,
          playTimeMinutes: 45,
          publisher: "Next Move",
          license: "local",
        },
        { id: "catan", name: "Catan", manualVersion: "5ª ed.", language: "pt-BR" },
      ],
    });
  });

  it("nunca manda o texto do manual nem campo fora da lista", async () => {
    const store = new MemoryManualStore({ azul: game({ ...AZUL, coverImage: "covers/azul.png" }) });
    const raw = await (await handleGames(store)).text();
    expect(raw).not.toContain("Manual secreto");
    expect(raw).not.toContain("Texto da editora");
    expect(JSON.parse(raw).games[0]).not.toHaveProperty("coverImage");
  });

  it("jogo com meta.json quebrado fica de fora; o resto continua", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const store = new MemoryManualStore({ azul: game(AZUL), ruim: { "meta.json": "{", "clean.md": "x" } });
    const body = await (await handleGames(store)).json();
    expect(body.games.map((g: GameMeta) => g.id)).toEqual(["azul"]);
    vi.restoreAllMocks();
  });

  it("cache curto e público: o catálogo só muda no deploy", async () => {
    const res = await handleGames(new MemoryManualStore({ azul: game(AZUL) }));
    expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    expect(res.headers.get("content-type")).toMatch(/^application\/json/);
  });

  it("erro ao ler a pasta dos manuais → 500 sem detalhes", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { listGameDirs: async () => { throw new Error("EACCES /srv/manuais"); } } as unknown as MemoryManualStore;
    const res = await handleGames(broken);
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(text).not.toContain("EACCES");
    expect(JSON.parse(text)).toEqual({ code: "internal_error", error: FRIENDLY_ERRORS.internalError });
    vi.restoreAllMocks();
  });

  it("erro 500 no idioma pedido (en) e pt-BR para idioma desconhecido", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { listGameDirs: async () => { throw new Error("x"); } } as unknown as MemoryManualStore;
    expect(await (await handleGames(broken, "en")).json()).toEqual({
      code: "internal_error",
      error: friendlyErrors("en").internalError,
    });
    expect(await (await handleGames(broken, "fr")).json()).toEqual({
      code: "internal_error",
      error: FRIENDLY_ERRORS.internalError,
    });
    vi.restoreAllMocks();
  });
});
