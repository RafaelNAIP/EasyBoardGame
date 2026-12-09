import { beforeEach, describe, expect, it, vi } from "vitest";
import { PgRateLimiter } from "@/lib/infra/pg-rate-limiter";
import type { SqlClient } from "@/lib/infra/db/sql";
import { migratedPostgres } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase R: per-IP fixed-window counter in Postgres. Vercel runs many instances, so a counter in
// memory would reset per instance; the database is shared. Real Postgres in memory (PGlite).

const HOUR = 3600;
const T0 = Date.parse("2026-12-07T10:00:00Z");

let sql: SqlClient;
let clock: number;
const now = () => clock;

beforeEach(async () => {
  ({ sql } = await migratedPostgres());
  clock = T0;
});

function limiter(limit = 3) {
  return new PgRateLimiter(sql, { limit, windowSeconds: HOUR, secret: "segredo-de-teste", now });
}

describe("PgRateLimiter", () => {
  it("libera até o limite e bloqueia o seguinte, dizendo quanto falta para a janela virar", async () => {
    const l = limiter(3);
    clock = T0 + 15 * 60 * 1000; // 10:15, window 10:00-11:00
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await l.hit("203.0.113.7"));
    expect(results.map((r) => r.allowed)).toEqual([true, true, true, false]);
    expect(results[3]!.retryAfterSeconds).toBe(45 * 60);
  });

  it("janela nova zera a contagem", async () => {
    const l = limiter(1);
    expect((await l.hit("203.0.113.7")).allowed).toBe(true);
    expect((await l.hit("203.0.113.7")).allowed).toBe(false);
    clock = T0 + HOUR * 1000;
    expect((await l.hit("203.0.113.7")).allowed).toBe(true);
  });

  it("cada IP tem a própria cota", async () => {
    const l = limiter(1);
    expect((await l.hit("203.0.113.7")).allowed).toBe(true);
    expect((await l.hit("198.51.100.2")).allowed).toBe(true);
    expect((await l.hit("203.0.113.7")).allowed).toBe(false);
  });

  it("a contagem é compartilhada entre instâncias (mesmo banco)", async () => {
    expect((await limiter(1).hit("203.0.113.7")).allowed).toBe(true);
    expect((await limiter(1).hit("203.0.113.7")).allowed).toBe(false);
  });

  it("o IP nunca é gravado: só um hash com segredo (outro segredo, outro hash)", async () => {
    await limiter().hit("203.0.113.7");
    await new PgRateLimiter(sql, { limit: 3, windowSeconds: HOUR, secret: "outro", now }).hit("203.0.113.7");
    const rows = await sql.query<{ key: string }>("select key from rate_limits");
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.key).not.toContain("203.0.113.7");
      expect(r.key).toMatch(/^[0-9a-f]{64}$/);
    }
    expect(rows[0]!.key).not.toBe(rows[1]!.key);
  });

  it("janelas antigas são apagadas (a tabela não cresce para sempre)", async () => {
    const l = limiter();
    await l.hit("203.0.113.7");
    await l.hit("198.51.100.2");
    clock = T0 + 2 * HOUR * 1000;
    await l.hit("192.0.2.9");
    const rows = await sql.query<{ n: number }>("select count(*)::int as n from rate_limits");
    expect(rows[0]!.n).toBe(1);
  });
});
