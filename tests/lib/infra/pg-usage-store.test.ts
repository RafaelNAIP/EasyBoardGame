import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsageCounter } from "@/lib/core/ports";
import { PgUsageStore } from "@/lib/infra/pg-usage-store";
import type { SqlClient } from "@/lib/infra/db/sql";
import { migratedPostgres } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase G1: all-or-nothing counters for the free tier, on real Postgres in memory (PGlite).
// LIMIT OF THIS FILE: PGlite has ONE connection, so Promise.all below never runs two statements at
// the same time. It proves the logic is correct when requests interleave one after the other, not the
// lock that protects real concurrent connections (Neon). That lock is argued in 0005_free_tier.sql.

const T0 = Date.parse("2026-12-19T15:00:00Z");
const DAY_END = new Date("2026-12-20T03:00:00Z");
const MONTH_END = new Date("2027-01-01T03:00:00Z");

let sql: SqlClient;
let clock: number;

beforeEach(async () => {
  ({ sql } = await migratedPostgres());
  clock = T0;
});

function store(secret = "segredo-de-teste") {
  return new PgUsageStore(sql, { secret, now: () => clock });
}

function count(subject: string | null, limit: number, over: Partial<UsageCounter> = {}): UsageCounter {
  return { scope: "person", subject, period: "d:2026-12-19", periodEnd: DAY_END, limit, amount: 1, money: false, ...over };
}

function money(limit: number, amount: number, over: Partial<UsageCounter> = {}): UsageCounter {
  return { scope: "site", subject: null, period: "m:2026-12", periodEnd: MONTH_END, limit, amount, money: true, ...over };
}

async function usedOf(): Promise<Record<string, number>> {
  const rows = await sql.query<{ key: string; period: string; used: number }>(
    "select key, period, used::int as used from usage_counters order by key, period",
  );
  return Object.fromEntries(rows.map((r) => [`${r.key.split(":")[0]}/${r.period}`, r.used]));
}

describe("reserve", () => {
  it("soma tudo e devolve o id da reserva e o uso atual de cada contador, na ordem pedida", async () => {
    const r = await store().reserve([count("ana", 5), money(5_000_000, 8100)]);
    expect(r).toMatchObject({ ok: true, used: [1, 8100] });
    expect(r.ok && r.reservationId).toMatch(/^[0-9a-f-]{36}$/);
    const r2 = await store().reserve([count("ana", 5), money(5_000_000, 100)]);
    expect(r2).toMatchObject({ ok: true, used: [2, 8200] });
  });

  it("o limite exato passa e o seguinte é bloqueado", async () => {
    const s = store();
    const results = [];
    for (let i = 0; i < 4; i++) results.push(await s.reserve([count("ana", 3)]));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    expect(results[3]).toEqual({ ok: false, blockedIndex: 0 });
  });

  it("dinheiro: cabe se uso + valor == limite, bloqueia se passar um micro-dólar", async () => {
    const s = store();
    expect((await s.reserve([money(1000, 600)])).ok).toBe(true);
    expect((await s.reserve([money(1000, 401)])).ok).toBe(false);
    expect((await s.reserve([money(1000, 400)])).ok).toBe(true);
  });

  it("um valor sozinho maior que o limite é bloqueado", async () => {
    expect(await store().reserve([money(1000, 1001)])).toEqual({ ok: false, blockedIndex: 0 });
  });

  it("um bloqueio não soma em nenhum contador e não cria reserva", async () => {
    const s = store();
    await s.reserve([count("ana", 1)]);
    const blocked = await s.reserve([count("bia", 5), count("ana", 1), money(5_000_000, 700)]);
    expect(blocked).toEqual({ ok: false, blockedIndex: 1 });
    expect(await usedOf()).toEqual({ "person/d:2026-12-19": 1 });
    const rows = await sql.query<{ n: number }>("select count(*)::int as n from usage_counters");
    expect(rows[0]!.n).toBe(1);
    const res = await sql.query<{ n: number }>("select count(*)::int as n from usage_reservations");
    expect(res[0]!.n).toBe(1);
    expect(await s.read([{ scope: "person", subject: "bia", period: "d:2026-12-19" }])).toEqual([0]);
  });

  it("com vários contadores cheios, informa o primeiro da lista", async () => {
    const s = store();
    await s.reserve([count("ana", 1), count("ana", 1, { scope: "ip" })]);
    expect(await s.reserve([count("ana", 1), count("ana", 1, { scope: "ip" })])).toEqual({ ok: false, blockedIndex: 0 });
    expect(await s.reserve([count("bia", 1), count("ana", 1, { scope: "ip" })])).toEqual({ ok: false, blockedIndex: 1 });
  });

  it("período novo começa do zero; o antigo continua guardado", async () => {
    const s = store();
    await s.reserve([count("ana", 1)]);
    const next = count("ana", 1, { period: "d:2026-12-20", periodEnd: new Date("2026-12-21T03:00:00Z") });
    expect((await s.reserve([next])).ok).toBe(true);
    expect(await s.read([count("ana", 1)])).toEqual([1]);
  });

  it("recusa lista vazia, contador repetido e números inválidos", async () => {
    const s = store();
    await expect(s.reserve([])).rejects.toThrow();
    await expect(s.reserve([count("ana", 5), count("ana", 5)])).rejects.toThrow();
    await expect(s.reserve([count("ana", 5, { amount: -1 })])).rejects.toThrow();
    await expect(s.reserve([count("ana", 5, { amount: 1.5 })])).rejects.toThrow();
    await expect(s.reserve([count("ana", 5, { limit: Number.NaN })])).rejects.toThrow();
    expect(await usedOf()).toEqual({});
  });

  it("pedidos ao mesmo tempo não furam o limite (ver o limite do PGlite no topo do arquivo)", async () => {
    const s = store();
    const results = await Promise.all(Array.from({ length: 12 }, () => s.reserve([count("ana", 3), money(1_000_000, 100)])));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect(await s.read([count("ana", 3), money(1_000_000, 0)])).toEqual([3, 300]);
  });

  it("pedidos ao mesmo tempo em dinheiro param no teto", async () => {
    const s = store();
    const results = await Promise.all(Array.from({ length: 10 }, (_, i) => s.reserve([count(`p${i}`, 5), money(1000, 300)])));
    expect(results.filter((r) => r.ok)).toHaveLength(3);
    expect((await s.read([money(1000, 0)]))[0]).toBe(900);
  });
});

describe("settle", () => {
  it("troca o valor reservado dos contadores de dinheiro pelo custo real; contagem fica", async () => {
    const s = store();
    const r = await s.reserve([count("ana", 5), money(5_000_000, 8100), money(500_000, 8100, { period: "d:2026-12-19", periodEnd: DAY_END })]);
    if (!r.ok) throw new Error("esperava reserva");
    expect(await s.settle(r.reservationId, 1200)).toBe(true);
    expect(await s.read([count("ana", 5), money(0, 0), money(0, 0, { period: "d:2026-12-19" })])).toEqual([1, 1200, 1200]);
  });

  it("repetir não muda nada", async () => {
    const s = store();
    const r = await s.reserve([money(5_000_000, 8100)]);
    if (!r.ok) throw new Error("esperava reserva");
    expect(await s.settle(r.reservationId, 1200)).toBe(true);
    expect(await s.settle(r.reservationId, 1200)).toBe(false);
    expect(await s.settle(r.reservationId, 7000)).toBe(false);
    expect(await s.read([money(0, 0)])).toEqual([1200]);
  });

  it("custo real maior que o reservado também é gravado (o gasto verdadeiro vale)", async () => {
    const s = store();
    const r = await s.reserve([money(5_000_000, 1000)]);
    if (!r.ok) throw new Error("esperava reserva");
    await s.settle(r.reservationId, 1500);
    expect(await s.read([money(0, 0)])).toEqual([1500]);
  });

  it("não mexe nas outras reservas do mesmo contador", async () => {
    const s = store();
    const a = await s.reserve([money(5_000_000, 1000)]);
    await s.reserve([money(5_000_000, 2000)]);
    if (!a.ok) throw new Error("esperava reserva");
    await s.settle(a.reservationId, 400);
    expect(await s.read([money(0, 0)])).toEqual([2400]);
  });

  it("reserva que não existe não muda nada", async () => {
    expect(await store().settle("00000000-0000-0000-0000-000000000000", 10)).toBe(false);
  });

  it("recusa custo negativo ou fracionado", async () => {
    const s = store();
    const r = await s.reserve([money(5_000_000, 1000)]);
    if (!r.ok) throw new Error("esperava reserva");
    await expect(s.settle(r.reservationId, -1)).rejects.toThrow();
    await expect(s.settle(r.reservationId, 1.5)).rejects.toThrow();
    expect(await s.read([money(0, 0)])).toEqual([1000]);
  });

  it("uma reserva nunca fechada continua contando", async () => {
    const s = store();
    await s.reserve([count("ana", 5), money(5_000_000, 8100)]);
    clock = T0 + 60 * 60 * 1000;
    expect(await s.read([count("ana", 5), money(0, 0)])).toEqual([1, 8100]);
  });
});

describe("release", () => {
  it("desfaz a reserva inteira, inclusive a pergunta da pessoa", async () => {
    const s = store();
    await s.reserve([count("ana", 5), money(5_000_000, 100)]);
    const r = await s.reserve([count("ana", 5), money(5_000_000, 8100)]);
    if (!r.ok) throw new Error("esperava reserva");
    expect(await s.release(r.reservationId)).toBe(true);
    expect(await s.read([count("ana", 5), money(0, 0)])).toEqual([1, 100]);
  });

  it("repetir não muda nada", async () => {
    const s = store();
    await s.reserve([count("ana", 5)]);
    const r = await s.reserve([count("ana", 5)]);
    if (!r.ok) throw new Error("esperava reserva");
    expect(await s.release(r.reservationId)).toBe(true);
    expect(await s.release(r.reservationId)).toBe(false);
    expect(await s.read([count("ana", 5)])).toEqual([1]);
  });

  it("depois de settle, release não vale; e depois de release, settle não vale", async () => {
    const s = store();
    const a = await s.reserve([count("ana", 5), money(5_000_000, 8100)]);
    const b = await s.reserve([count("bia", 5), money(5_000_000, 5000)]);
    if (!a.ok || !b.ok) throw new Error("esperava reservas");
    await s.settle(a.reservationId, 1000);
    expect(await s.release(a.reservationId)).toBe(false);
    await s.release(b.reservationId);
    expect(await s.settle(b.reservationId, 1000)).toBe(false);
    expect(await s.read([count("ana", 5), count("bia", 5), money(0, 0)])).toEqual([1, 0, 1000]);
  });

  it("liberar abre vaga: a pessoa volta a poder perguntar", async () => {
    const s = store();
    const r = await s.reserve([count("ana", 1)]);
    if (!r.ok) throw new Error("esperava reserva");
    expect((await s.reserve([count("ana", 1)])).ok).toBe(false);
    await s.release(r.reservationId);
    expect((await s.reserve([count("ana", 1)])).ok).toBe(true);
  });
});

describe("read", () => {
  it("devolve o uso de cada contador na ordem, 0 para quem nunca contou", async () => {
    const s = store();
    await s.reserve([count("ana", 5)]);
    expect(await s.read([count("bia", 5), count("ana", 5)])).toEqual([0, 1]);
  });

  it("ler não cria nem muda contador", async () => {
    await store().read([count("ana", 5)]);
    expect(await usedOf()).toEqual({});
  });
});

describe("privacidade das chaves", () => {
  it("pessoa e IP só existem como HMAC: o texto original não aparece em nenhuma tabela", async () => {
    const s = store();
    await s.reserve([count("pessoa-secreta", 5), count("203.0.113.7", 20, { scope: "ip" })]);
    const rows = await sql.query<{ key: string }>("select key from usage_counters order by key");
    const items = await sql.query<{ key: string }>("select key from usage_reservation_items");
    for (const r of [...rows, ...items]) {
      expect(r.key).not.toContain("pessoa-secreta");
      expect(r.key).not.toContain("203.0.113.7");
      expect(r.key).toMatch(/^(person|ip):[0-9a-f]{64}$/);
    }
  });

  it("o mesmo texto em domínios diferentes gera chaves diferentes", async () => {
    await store().reserve([count("igual", 5), count("igual", 5, { scope: "ip" })]);
    const rows = await sql.query<{ key: string }>("select key from usage_counters");
    const digests = rows.map((r) => r.key.split(":")[1]);
    expect(new Set(digests).size).toBe(2);
  });

  it("outro segredo, outra chave", async () => {
    await store("um").reserve([count("ana", 5)]);
    await store("dois").reserve([count("ana", 5)]);
    const rows = await sql.query<{ key: string }>("select key from usage_counters");
    expect(rows).toHaveLength(2);
  });

  it("sem segredo não funciona", () => {
    expect(() => new PgUsageStore(sql, { secret: "" })).toThrow();
  });

  it("contador sem pessoa (site) tem chave fixa e legível", async () => {
    await store().reserve([money(5_000_000, 1)]);
    const rows = await sql.query<{ key: string }>("select key from usage_counters");
    expect(rows).toEqual([{ key: "site:" }]);
  });
});

describe("limpeza de 35 dias", () => {
  const DAY = 24 * 60 * 60 * 1000;

  async function insertOld(key: string, period: string, endedDaysAgo: number) {
    await sql.query("insert into usage_counters (key, period, period_end, used) values ($1, $2, $3::timestamptz, 1)", [
      key,
      period,
      new Date(clock - endedDaysAgo * DAY).toISOString(),
    ]);
  }

  it("apaga contadores que terminaram há mais de 35 dias e guarda o resto", async () => {
    await insertOld("x:old", "d:old", 36);
    await insertOld("x:recent", "d:recent", 34);
    await store().reserve([count("ana", 5)]);
    const rows = await sql.query<{ key: string }>("select key from usage_counters order by key");
    expect(rows.map((r) => r.key).filter((k) => k.startsWith("x:"))).toEqual(["x:recent"]);
  });

  it("nunca apaga o dia nem o mês corrente, mesmo com o relógio muito à frente do início deles", async () => {
    const s = store();
    await s.reserve([count("ana", 5), money(5_000_000, 100)]);
    clock = T0 + 10 * DAY; // the 19-Dec day is over by 9 days, the December month is still current
    await s.reserve([count("bia", 5, { period: "d:2026-12-29", periodEnd: new Date(T0 + 11 * DAY) })]);
    expect(await s.read([count("ana", 5), money(0, 0)])).toEqual([1, 100]);
    clock = T0 + 30 * DAY; // January 18: December's month ended 17 days ago
    await s.reserve([count("cris", 5, { period: "d:2027-01-18", periodEnd: new Date(T0 + 31 * DAY) })]);
    expect(await s.read([money(0, 0)])).toEqual([100]);
  });

  it("apaga reservas com mais de 35 dias (e os itens delas); as recentes ficam", async () => {
    const s = store();
    const old = await s.reserve([count("ana", 5)]);
    clock = T0 + 20 * DAY;
    const mid = await s.reserve([count("bia", 5, { period: "d:2027-01-08", periodEnd: new Date(clock + DAY) })]);
    clock = T0 + 36 * DAY;
    await s.reserve([count("cris", 5, { period: "d:2027-01-24", periodEnd: new Date(clock + DAY) })]);
    const ids = (await sql.query<{ id: string }>("select id from usage_reservations")).map((r) => r.id);
    if (!old.ok || !mid.ok) throw new Error("esperava reservas");
    expect(ids).not.toContain(old.reservationId);
    expect(ids).toContain(mid.reservationId);
    const items = await sql.query<{ n: number }>("select count(*)::int as n from usage_reservation_items");
    expect(items[0]!.n).toBe(2);
  });

  it("fechar uma reserva cujo contador já foi apagado não dá erro", async () => {
    const s = store();
    const r = await s.reserve([count("ana", 5), money(5_000_000, 100)]);
    if (!r.ok) throw new Error("esperava reserva");
    await sql.query("delete from usage_counters");
    expect(await s.release(r.reservationId)).toBe(true);
    expect(await usedOf()).toEqual({});
  });
});

describe("esquema 0005_free_tier", () => {
  it("convites guardam só o hash do código, o nome do grupo, a validade e ligado/desligado", async () => {
    await sql.query(
      "insert into invites (id, code_hash, group_name, expires_at) values ('i1', 'hash1', 'Loja X', '2027-01-10T00:00:00Z')",
    );
    expect(await sql.query("select id, group_name, enabled from invites")).toEqual([
      { id: "i1", group_name: "Loja X", enabled: true },
    ]);
    await expect(
      sql.query("insert into invites (id, code_hash, group_name, expires_at) values ('i2', 'hash1', 'Outra', now())"),
    ).rejects.toThrow(/duplicate key|unique/i);
    await expect(sql.query("insert into invites (id, code_hash, group_name) values ('i3', 'h3', 'Sem data')")).rejects.toThrow(
      /null value|not-null/i,
    );
    const cols = await sql.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_name = 'invites'",
    );
    expect(cols.map((c) => c.column_name)).not.toContain("code");
  });

  it("o banco não aceita uso negativo nem estado de reserva inventado", async () => {
    await expect(
      sql.query("insert into usage_counters (key, period, period_end, used) values ('k', 'p', now(), -1)"),
    ).rejects.toThrow();
    await expect(
      sql.query("insert into usage_reservations (id, created_at, status) values ('r', now(), 'quase')"),
    ).rejects.toThrow();
  });

  it("não reusa a rate_limits", async () => {
    await store().reserve([count("ana", 5)]);
    expect(await sql.query("select key from rate_limits")).toEqual([]);
  });
});
