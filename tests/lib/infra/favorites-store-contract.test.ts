import { describe, expect, it, vi } from "vitest";
import type { FavoritesStore } from "@/lib/core/ports";
import { PgFavoritesStore } from "@/lib/infra/pg-favorites-store";
import { MemoryFavoritesStore } from "../../helpers/memory-favorites-store";
import { migratedPostgres } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase C2: the same contract for the in-memory fake (used by the core tests) and the real
// Postgres store (PGlite here, Neon in production). If they differ, the core tests lie.

const ANA = "user-ana";
const BIA = "user-bia";
const WEIRD = "x' or '1'='1";

function at(minute: number): Date {
  return new Date(Date.UTC(2026, 11, 10, 12, minute, 0, 123));
}

/** Rows sorted by game id, so the contract does not depend on the store's own order. */
async function rows(store: FavoritesStore, userId: string) {
  return (await store.list(userId)).sort((a, b) => (a.gameId < b.gameId ? -1 : 1));
}

const stores: [string, () => Promise<FavoritesStore>][] = [
  ["fake em memória", async () => new MemoryFavoritesStore()],
  [
    "Postgres (PGlite)",
    async () => {
      const { sql } = await migratedPostgres();
      // Since C3 a favorite belongs to an existing user (foreign key, 0004_auth.sql).
      for (const id of [ANA, BIA, WEIRD]) {
        await sql.query(`insert into "user" (id, name, email, "emailVerified") values ($1, 'x', $1 || '@x.test', true)`, [id]);
      }
      return new PgFavoritesStore(sql);
    },
  ],
];

describe.each(stores)("contrato do FavoritesStore: %s", (_name, make) => {
  it("sem favoritos devolve lista vazia", async () => {
    const store = await make();
    expect(await store.list(ANA)).toEqual([]);
  });

  it("guarda o jogo com a data exata recebida", async () => {
    const store = await make();
    await store.add(ANA, "azul", at(1));
    await store.add(ANA, "catan", at(2));
    expect(await rows(store, ANA)).toEqual([
      { gameId: "azul", createdAt: at(1) },
      { gameId: "catan", createdAt: at(2) },
    ]);
  });

  it("guardar o mesmo par de novo não duplica e mantém a primeira data", async () => {
    const store = await make();
    await store.add(ANA, "azul", at(1));
    await store.add(ANA, "azul", at(9));
    expect(await store.list(ANA)).toEqual([{ gameId: "azul", createdAt: at(1) }]);
  });

  it("cada pessoa tem a própria lista", async () => {
    const store = await make();
    await store.add(ANA, "azul", at(1));
    await store.add(BIA, "azul", at(2));
    await store.add(BIA, "catan", at(3));
    expect(await rows(store, ANA)).toEqual([{ gameId: "azul", createdAt: at(1) }]);
    expect(await rows(store, BIA)).toEqual([
      { gameId: "azul", createdAt: at(2) },
      { gameId: "catan", createdAt: at(3) },
    ]);
  });

  it("remove só o par pedido", async () => {
    const store = await make();
    await store.add(ANA, "azul", at(1));
    await store.add(ANA, "catan", at(2));
    await store.add(BIA, "azul", at(3));
    await store.remove(ANA, "azul");
    expect(await rows(store, ANA)).toEqual([{ gameId: "catan", createdAt: at(2) }]);
    expect(await rows(store, BIA)).toEqual([{ gameId: "azul", createdAt: at(3) }]);
  });

  it("remover o que não está lá não é erro", async () => {
    const store = await make();
    await expect(store.remove(ANA, "azul")).resolves.toBeUndefined();
    expect(await store.list(ANA)).toEqual([]);
  });

  it("depois de remover, guardar de novo usa a data nova", async () => {
    const store = await make();
    await store.add(ANA, "azul", at(1));
    await store.remove(ANA, "azul");
    await store.add(ANA, "azul", at(5));
    expect(await store.list(ANA)).toEqual([{ gameId: "azul", createdAt: at(5) }]);
  });

  it("aceita jogo que não está na tabela da busca (nem todo jogo do catálogo foi indexado)", async () => {
    const store = await make();
    await store.add(ANA, "jogo-sem-indice", at(1));
    expect(await store.list(ANA)).toEqual([{ gameId: "jogo-sem-indice", createdAt: at(1) }]);
  });

  it("ids com aspas e caracteres especiais não quebram nem escapam do usuário", async () => {
    const store = await make();
    const weird = WEIRD;
    await store.add(weird, "azul", at(1));
    expect(await store.list(ANA)).toEqual([]);
    expect(await store.list(weird)).toEqual([{ gameId: "azul", createdAt: at(1) }]);
  });
});
