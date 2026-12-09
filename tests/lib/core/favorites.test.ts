import { describe, expect, it } from "vitest";
import { addFavorite, listFavorites, MAX_FAVORITES, removeFavorite } from "@/lib/core/favorites";
import { FavoritesLimitError, GameNotFoundError } from "@/lib/core/errors";
import type { FavoriteEntry, FavoritesStore } from "@/lib/core/ports";
import { MemoryFavoritesStore } from "../../helpers/memory-favorites-store";

const CATALOG = new Set(["azul", "catan", "exemplo"]);
const ANA = "user-ana";
const BIA = "user-bia";

function at(minute: number): Date {
  return new Date(Date.UTC(2026, 11, 10, 12, minute));
}

/** Store whose list() returns exactly the given rows (to test ordering and filtering alone). */
function storeWith(rows: FavoriteEntry[]): FavoritesStore {
  return {
    list: async () => rows,
    add: async () => {
      throw new Error("add não devia ser chamado");
    },
    remove: async () => {
      throw new Error("remove não devia ser chamado");
    },
  };
}

describe("listFavorites", () => {
  it("devolve os ids do mais recente para o mais antigo", async () => {
    const store = storeWith([
      { gameId: "azul", createdAt: at(1) },
      { gameId: "exemplo", createdAt: at(3) },
      { gameId: "catan", createdAt: at(2) },
    ]);
    expect(await listFavorites(store, ANA, CATALOG)).toEqual(["exemplo", "catan", "azul"]);
  });

  it("empate no horário fica em ordem estável pelo id", async () => {
    const store = storeWith([
      { gameId: "exemplo", createdAt: at(1) },
      { gameId: "azul", createdAt: at(1) },
      { gameId: "catan", createdAt: at(1) },
    ]);
    expect(await listFavorites(store, ANA, CATALOG)).toEqual(["azul", "catan", "exemplo"]);
  });

  it("jogo que saiu do catálogo some da lista sem quebrar", async () => {
    const store = storeWith([
      { gameId: "azul", createdAt: at(1) },
      { gameId: "jogo-removido", createdAt: at(2) },
    ]);
    expect(await listFavorites(store, ANA, CATALOG)).toEqual(["azul"]);
  });

  it("sem favoritos devolve lista vazia", async () => {
    expect(await listFavorites(new MemoryFavoritesStore(), ANA, CATALOG)).toEqual([]);
  });

  it("cada pessoa vê só os próprios favoritos", async () => {
    const store = new MemoryFavoritesStore();
    await addFavorite(store, ANA, "azul", CATALOG, at(1));
    await addFavorite(store, BIA, "catan", CATALOG, at(2));
    expect(await listFavorites(store, ANA, CATALOG)).toEqual(["azul"]);
    expect(await listFavorites(store, BIA, CATALOG)).toEqual(["catan"]);
  });
});

describe("addFavorite", () => {
  it("favorita um jogo do catálogo", async () => {
    const store = new MemoryFavoritesStore();
    expect(await addFavorite(store, ANA, "azul", CATALOG, at(1))).toBe("added");
    expect(await store.list(ANA)).toEqual([{ gameId: "azul", createdAt: at(1) }]);
  });

  it("favoritar duas vezes não duplica nem muda a ordem", async () => {
    const store = new MemoryFavoritesStore();
    await addFavorite(store, ANA, "azul", CATALOG, at(1));
    await addFavorite(store, ANA, "catan", CATALOG, at(2));
    expect(await addFavorite(store, ANA, "azul", CATALOG, at(3))).toBe("already");
    expect(await store.list(ANA)).toEqual([
      { gameId: "azul", createdAt: at(1) },
      { gameId: "catan", createdAt: at(2) },
    ]);
    expect(await listFavorites(store, ANA, CATALOG)).toEqual(["catan", "azul"]);
  });

  it("jogo fora do catálogo é GameNotFoundError e nada é salvo", async () => {
    const store = new MemoryFavoritesStore();
    await expect(addFavorite(store, ANA, "nao-existe", CATALOG, at(1))).rejects.toThrow(GameNotFoundError);
    await expect(addFavorite(store, ANA, "../azul", CATALOG, at(1))).rejects.toThrow(GameNotFoundError);
    expect(await store.list(ANA)).toEqual([]);
  });

  describe(`teto de ${MAX_FAVORITES} favoritos`, () => {
    const BIG = new Set(Array.from({ length: MAX_FAVORITES + 2 }, (_, i) => `jogo-${i}`));

    async function fill(store: FavoritesStore, count: number) {
      for (let i = 0; i < count; i++) await addFavorite(store, ANA, `jogo-${i}`, BIG, at(0));
    }

    it(`o ${MAX_FAVORITES}º entra e o seguinte é FavoritesLimitError`, async () => {
      const store = new MemoryFavoritesStore();
      await fill(store, MAX_FAVORITES - 1);
      expect(await addFavorite(store, ANA, `jogo-${MAX_FAVORITES - 1}`, BIG, at(1))).toBe("added");
      await expect(addFavorite(store, ANA, `jogo-${MAX_FAVORITES}`, BIG, at(2))).rejects.toThrow(
        FavoritesLimitError,
      );
      expect((await store.list(ANA)).length).toBe(MAX_FAVORITES);
    });

    it("no teto, favoritar de novo um que já está não é erro", async () => {
      const store = new MemoryFavoritesStore();
      await fill(store, MAX_FAVORITES);
      expect(await addFavorite(store, ANA, "jogo-0", BIG, at(5))).toBe("already");
    });

    it("favorito de jogo que saiu do catálogo não ocupa lugar no teto", async () => {
      const store = new MemoryFavoritesStore();
      await fill(store, MAX_FAVORITES);
      const smaller = new Set([...BIG].filter((id) => id !== "jogo-0"));
      expect(await addFavorite(store, ANA, `jogo-${MAX_FAVORITES}`, smaller, at(5))).toBe("added");
    });

    it("o teto é por pessoa", async () => {
      const store = new MemoryFavoritesStore();
      await fill(store, MAX_FAVORITES);
      expect(await addFavorite(store, BIA, "jogo-0", BIG, at(5))).toBe("added");
    });
  });
});

describe("removeFavorite", () => {
  it("remove só o jogo pedido", async () => {
    const store = new MemoryFavoritesStore();
    await addFavorite(store, ANA, "azul", CATALOG, at(1));
    await addFavorite(store, ANA, "catan", CATALOG, at(2));
    await removeFavorite(store, ANA, "azul");
    expect(await listFavorites(store, ANA, CATALOG)).toEqual(["catan"]);
  });

  it("remover o que não está lá não é erro", async () => {
    const store = new MemoryFavoritesStore();
    await expect(removeFavorite(store, ANA, "azul")).resolves.toBeUndefined();
    await expect(removeFavorite(store, ANA, "jogo-removido")).resolves.toBeUndefined();
  });

  it("remove mesmo jogo que saiu do catálogo", async () => {
    const store = new MemoryFavoritesStore();
    await store.add(ANA, "jogo-removido", at(1));
    await removeFavorite(store, ANA, "jogo-removido");
    expect(await store.list(ANA)).toEqual([]);
  });

  it("não mexe nos favoritos de outra pessoa", async () => {
    const store = new MemoryFavoritesStore();
    await addFavorite(store, ANA, "azul", CATALOG, at(1));
    await addFavorite(store, BIA, "azul", CATALOG, at(1));
    await removeFavorite(store, ANA, "azul");
    expect(await listFavorites(store, BIA, CATALOG)).toEqual(["azul"]);
  });
});
