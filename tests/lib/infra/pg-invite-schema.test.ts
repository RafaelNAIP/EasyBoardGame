import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UsageCounter } from "@/lib/core/ports";
import { PgUsageStore } from "@/lib/infra/pg-usage-store";
import type { SqlClient } from "@/lib/infra/db/sql";
import { migratedPostgres } from "../../helpers/pglite";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase G4: migration 0006 and the question count the `convite listar` command shows.

let sql: SqlClient;
beforeEach(async () => {
  ({ sql } = await migratedPostgres());
});

describe("esquema 0006_invite_show_name", () => {
  it("convite antigo (sem a coluna no insert) fica com show_name falso", async () => {
    await sql.query("insert into invites (id, code_hash, group_name, expires_at) values ('i1', 'h1', 'Loja X', now())");
    expect(await sql.query("select show_name from invites")).toEqual([{ show_name: false }]);
  });
  it("a coluna é booleana e não aceita nulo", async () => {
    await expect(
      sql.query("insert into invites (id, code_hash, group_name, expires_at, show_name) values ('i2', 'h2', 'L', now(), null)"),
    ).rejects.toThrow(/null value|not-null/i);
    await sql.query("insert into invites (id, code_hash, group_name, expires_at, show_name) values ('i3', 'h3', 'L', now(), true)");
    expect(await sql.query("select show_name from invites where id = 'i3'")).toEqual([{ show_name: true }]);
  });
});

const DAY_END = new Date("2026-12-20T03:00:00Z");
const MONTH_END = new Date("2027-01-01T03:00:00Z");
const person = (id: string): UsageCounter => ({ scope: "person", subject: id, period: "d:2026-12-19", periodEnd: DAY_END, limit: 99, amount: 1, money: false });
const invite = (id: string, amount = 100): UsageCounter => ({ scope: "invite", subject: id, period: "m:2026-12", periodEnd: MONTH_END, limit: 1_500_000, amount, money: true });
const ref = (id: string) => ({ scope: "invite", subject: id, period: "m:2026-12" });

describe("PgUsageStore.questionsOf", () => {
  const store = () => new PgUsageStore(sql, { secret: "segredo-de-teste", now: () => Date.parse("2026-12-19T15:00:00Z") });

  it("conta as perguntas do convite no mês; reserva devolvida não conta; outro convite não entra", async () => {
    const s = store();
    expect(await s.questionsOf(ref("conv-a"))).toBe(0);
    const a1 = await s.reserve([person("p1"), invite("conv-a")]);
    await s.reserve([person("p2"), invite("conv-a")]);
    await s.reserve([person("p3"), invite("conv-b")]);
    expect(await s.questionsOf(ref("conv-a"))).toBe(2);
    if (!a1.ok) throw new Error("esperava reserva");
    await s.release(a1.reservationId);
    expect(await s.questionsOf(ref("conv-a"))).toBe(1);
    expect(await s.questionsOf(ref("conv-b"))).toBe(1);
  });

  it("pergunta já paga (settle) continua contando", async () => {
    const s = store();
    const r = await s.reserve([person("p1"), invite("conv-a")]);
    if (!r.ok) throw new Error("esperava reserva");
    await s.settle(r.reservationId, 40);
    expect(await s.questionsOf(ref("conv-a"))).toBe(1);
  });

  it("outro mês começa do zero", async () => {
    const s = store();
    await s.reserve([person("p1"), invite("conv-a")]);
    expect(await s.questionsOf({ ...ref("conv-a"), period: "m:2027-01" })).toBe(0);
  });

  it("só conta contadores de dinheiro: o da pessoa no mesmo período não vira pergunta", async () => {
    const s = store();
    await s.reserve([person("p1"), invite("conv-a")]);
    expect(await s.questionsOf({ scope: "person", subject: "p1", period: "d:2026-12-19" })).toBe(0);
  });
});
