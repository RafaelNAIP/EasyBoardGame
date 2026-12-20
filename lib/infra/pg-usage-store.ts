import { createHmac, randomUUID } from "node:crypto";
import type { UsageCounter, UsageCounterRef, UsageQuestionCounter, UsageReserveResult, UsageStore } from "../core/ports";
import type { SqlClient } from "./db/sql";

export interface PgUsageStoreOptions {
  /** HMAC secret: counters store a keyed hash of the person and the IP, never the raw value. */
  secret: string;
  /** Clock in ms (tests). Default: Date.now. */
  now?: () => number;
}

const SCOPE = /^[a-z_]+$/;

/**
 * Free-tier counters in Postgres (migration 0005). Each operation is ONE call to a plpgsql function
 * that takes a database lock first, because Neon over HTTP has no transaction across calls.
 */
export class PgUsageStore implements UsageStore, UsageQuestionCounter {
  constructor(
    private readonly sql: SqlClient,
    private readonly opts: PgUsageStoreOptions,
  ) {
    if (!opts.secret) throw new Error("PgUsageStore needs a non-empty secret");
  }

  async reserve(counters: UsageCounter[]): Promise<UsageReserveResult> {
    if (counters.length === 0) throw new Error("reserve needs at least one counter");
    const seen = new Set<string>();
    const payload = counters.map((c, idx) => {
      for (const n of [c.limit, c.amount]) {
        if (!Number.isSafeInteger(n) || n < 0) throw new Error("limit and amount must be non-negative integers");
      }
      const key = this.keyOf(c);
      if (seen.has(`${key}|${c.period}`)) throw new Error("duplicate counter in one reservation");
      seen.add(`${key}|${c.period}`);
      return { idx, key, period: c.period, period_end: c.periodEnd.toISOString(), lim: c.limit, amount: c.amount, money: c.money };
    });
    const now = new Date((this.opts.now ?? Date.now)()).toISOString();
    const id = randomUUID();
    const rows = await this.sql.query<{ r: unknown }>("select usage_reserve($1, $2::jsonb, $3::timestamptz) as r", [
      id,
      JSON.stringify(payload),
      now,
    ]);
    const r = parseJson(rows[0]?.r) as { ok: boolean; blocked?: number; used?: unknown[] };
    if (!r.ok) return { ok: false, blockedIndex: Number(r.blocked) };
    return { ok: true, reservationId: id, used: (r.used ?? []).map(Number) };
  }

  async settle(reservationId: string, actualMicros: number): Promise<boolean> {
    if (!Number.isSafeInteger(actualMicros) || actualMicros < 0) throw new Error("actualMicros must be a non-negative integer");
    const rows = await this.sql.query<{ ok: boolean }>("select usage_settle($1, $2) as ok", [reservationId, actualMicros]);
    return rows[0]?.ok === true;
  }

  async release(reservationId: string): Promise<boolean> {
    const rows = await this.sql.query<{ ok: boolean }>("select usage_release($1) as ok", [reservationId]);
    return rows[0]?.ok === true;
  }

  async read(counters: UsageCounterRef[]): Promise<number[]> {
    if (counters.length === 0) return [];
    const payload = counters.map((c, idx) => ({ idx, key: this.keyOf(c), period: c.period }));
    const rows = await this.sql.query<{ used: number | string }>(
      `select coalesce(u.used, 0)::float8 as used
       from jsonb_to_recordset($1::jsonb) as c(idx int, key text, period text)
       left join usage_counters u on u.key = c.key and u.period = c.period
       order by c.idx`,
      [JSON.stringify(payload)],
    );
    return rows.map((r) => Number(r.used));
  }

  /** Questions held by a money counter: its reservations not given back (settled and still-open ones count). */
  async questionsOf(ref: UsageCounterRef): Promise<number> {
    const rows = await this.sql.query<{ n: number | string }>(
      `select count(*)::float8 as n
       from usage_reservation_items i
       join usage_reservations r on r.id = i.reservation_id
       where i.key = $1 and i.period = $2 and i.money and r.status <> 'released'`,
      [this.keyOf(ref), ref.period],
    );
    return Number(rows[0]?.n ?? 0);
  }

  /** "<scope>:<HMAC>"; the scope is mixed into the HMAC so the same text in two scopes never collides. */
  private keyOf(c: UsageCounterRef): string {
    if (!SCOPE.test(c.scope)) throw new Error(`invalid scope "${c.scope}"`);
    if (c.subject === null) return `${c.scope}:`;
    return `${c.scope}:${createHmac("sha256", this.opts.secret).update(`${c.scope}\0${c.subject}`).digest("hex")}`;
  }
}

function parseJson(value: unknown): unknown {
  return typeof value === "string" ? JSON.parse(value) : value;
}
