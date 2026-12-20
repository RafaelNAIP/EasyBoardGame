import { describe, expect, it, vi } from "vitest";
import type { InviteStore, NewInvite } from "@/lib/core/ports";
import { PgInviteStore } from "@/lib/infra/pg-invite-store";
import { MemoryInviteStore } from "../../helpers/memory-invite-store";
import { migratedPostgres } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase G4: the same contract for the in-memory fake (used by the route tests) and the real Postgres
// store (PGlite here, Neon in production). If they differ, the route tests lie.

const WEIRD = "x' or '1'='1";

function newInvite(over: Partial<NewInvite> = {}): NewInvite {
  return {
    id: "aaaaaaaaaaaaaaaaaaaaaa",
    codeHash: "h".repeat(64),
    groupName: "Loja Ludo",
    showName: false,
    expiresAt: new Date("2027-01-19T12:00:00.123Z"),
    createdAt: new Date("2026-12-20T12:00:00.456Z"),
    ...over,
  };
}

const stores: [string, () => Promise<InviteStore>][] = [
  ["fake em memória", async () => new MemoryInviteStore()],
  ["Postgres (PGlite)", async () => new PgInviteStore((await migratedPostgres()).sql)],
];

describe.each(stores)("InviteStore · %s", (_name, make) => {
  it("create devolve o convite ligado, com os campos e o instante exato (milissegundos)", async () => {
    const store = await make();
    expect(await store.create(newInvite({ showName: true }))).toEqual({
      id: "aaaaaaaaaaaaaaaaaaaaaa",
      groupName: "Loja Ludo",
      showName: true,
      expiresAt: new Date("2027-01-19T12:00:00.123Z"),
      enabled: true,
      createdAt: new Date("2026-12-20T12:00:00.456Z"),
    });
  });

  it("showName começa falso quando a loja não autorizou e persiste", async () => {
    const store = await make();
    await store.create(newInvite());
    expect((await store.findById("aaaaaaaaaaaaaaaaaaaaaa"))?.showName).toBe(false);
    await store.create(newInvite({ id: "bbbbbbbbbbbbbbbbbbbbbb", codeHash: "i".repeat(64), showName: true }));
    expect((await store.findById("bbbbbbbbbbbbbbbbbbbbbb"))?.showName).toBe(true);
  });

  it("acha por id e por hash do código; o que não existe é null", async () => {
    const store = await make();
    await store.create(newInvite());
    expect((await store.findById("aaaaaaaaaaaaaaaaaaaaaa"))?.groupName).toBe("Loja Ludo");
    expect((await store.findByCodeHash("h".repeat(64)))?.id).toBe("aaaaaaaaaaaaaaaaaaaaaa");
    expect(await store.findById("cccccccccccccccccccccc")).toBeNull();
    expect(await store.findByCodeHash("z".repeat(64))).toBeNull();
    expect(await store.findById(WEIRD)).toBeNull();
    expect(await store.findByCodeHash(WEIRD)).toBeNull();
  });

  it("a busca por hash não casa por prefixo nem por maiúsculas", async () => {
    const store = await make();
    await store.create(newInvite({ codeHash: "abcdef" }));
    expect(await store.findByCodeHash("abc")).toBeNull();
    expect(await store.findByCodeHash("ABCDEF")).toBeNull();
  });

  it("list devolve todos, do mais antigo ao mais novo", async () => {
    const store = await make();
    await store.create(newInvite({ id: "bbbbbbbbbbbbbbbbbbbbbb", codeHash: "2", createdAt: new Date("2026-12-21T00:00:00Z") }));
    await store.create(newInvite({ id: "aaaaaaaaaaaaaaaaaaaaaa", codeHash: "1", createdAt: new Date("2026-12-20T00:00:00Z") }));
    expect((await store.list()).map((i) => i.id)).toEqual(["aaaaaaaaaaaaaaaaaaaaaa", "bbbbbbbbbbbbbbbbbbbbbb"]);
    expect(await (await make()).list()).toEqual([]);
  });

  it("não guarda dois convites com o mesmo hash nem o mesmo id", async () => {
    const store = await make();
    await store.create(newInvite());
    await expect(store.create(newInvite({ id: "bbbbbbbbbbbbbbbbbbbbbb" }))).rejects.toThrow();
    await expect(store.create(newInvite({ codeHash: "outro" }))).rejects.toThrow();
    expect(await store.list()).toHaveLength(1);
  });

  it("renew troca só a validade; devolve false para um id que não existe", async () => {
    const store = await make();
    await store.create(newInvite());
    expect(await store.renew("aaaaaaaaaaaaaaaaaaaaaa", new Date("2027-03-01T00:00:00.5Z"))).toBe(true);
    const after = await store.findById("aaaaaaaaaaaaaaaaaaaaaa");
    expect(after?.expiresAt).toEqual(new Date("2027-03-01T00:00:00.5Z"));
    expect(after?.groupName).toBe("Loja Ludo");
    expect(after?.enabled).toBe(true);
    expect(await store.renew("cccccccccccccccccccccc", new Date())).toBe(false);
  });

  it("replaceCodeHash: o código antigo deixa de achar o convite e o novo acha; o id continua o mesmo", async () => {
    const store = await make();
    await store.create(newInvite());
    expect(await store.replaceCodeHash("aaaaaaaaaaaaaaaaaaaaaa", "n".repeat(64))).toBe(true);
    expect(await store.findByCodeHash("h".repeat(64))).toBeNull();
    expect((await store.findByCodeHash("n".repeat(64)))?.id).toBe("aaaaaaaaaaaaaaaaaaaaaa");
    expect(await store.replaceCodeHash("cccccccccccccccccccccc", "q")).toBe(false);
  });

  it("replaceCodeHash não aceita o hash de outro convite", async () => {
    const store = await make();
    await store.create(newInvite());
    await store.create(newInvite({ id: "bbbbbbbbbbbbbbbbbbbbbb", codeHash: "o".repeat(64) }));
    await expect(store.replaceCodeHash("aaaaaaaaaaaaaaaaaaaaaa", "o".repeat(64))).rejects.toThrow();
    expect((await store.findByCodeHash("h".repeat(64)))?.id).toBe("aaaaaaaaaaaaaaaaaaaaaa");
  });

  it("setEnabled desliga e liga, só o convite pedido; false para id que não existe", async () => {
    const store = await make();
    await store.create(newInvite());
    await store.create(newInvite({ id: "bbbbbbbbbbbbbbbbbbbbbb", codeHash: "o".repeat(64) }));
    expect(await store.setEnabled("aaaaaaaaaaaaaaaaaaaaaa", false)).toBe(true);
    expect((await store.findById("aaaaaaaaaaaaaaaaaaaaaa"))?.enabled).toBe(false);
    expect((await store.findById("bbbbbbbbbbbbbbbbbbbbbb"))?.enabled).toBe(true);
    expect(await store.setEnabled("aaaaaaaaaaaaaaaaaaaaaa", true)).toBe(true);
    expect((await store.findById("aaaaaaaaaaaaaaaaaaaaaa"))?.enabled).toBe(true);
    expect(await store.setEnabled("cccccccccccccccccccccc", false)).toBe(false);
  });

  it("nome com aspas, acento e emoji volta igual", async () => {
    const store = await make();
    await store.create(newInvite({ groupName: `Café "Jogo & Cia" ${WEIRD} 🎲` }));
    expect((await store.findById("aaaaaaaaaaaaaaaaaaaaaa"))?.groupName).toBe(`Café "Jogo & Cia" ${WEIRD} 🎲`);
  });
});
