import type { UsageCounter, UsageCounterRef, UsageReserveResult, UsageStore } from "@/lib/core/ports";

// In-memory UsageStore for the route tests: the same all-or-nothing rules as PgUsageStore, plus a
// log of every call and switches to make it fail or hang. No paid call, no database.

export type UsageCall =
  | { op: "reserve"; counters: UsageCounter[] }
  | { op: "settle"; reservationId: string; actualMicros: number }
  | { op: "release"; reservationId: string };

export class MemoryUsageStore implements UsageStore {
  calls: UsageCall[] = [];
  used = new Map<string, number>();
  /** Makes `reserve` reject (Error) or never answer ("hang"). */
  reserveFails?: Error | "hang";
  settleFails?: Error;
  releaseFails?: Error;
  /** Waits this long before `settle` answers (proves the response waits for it). */
  settleDelayMs = 0;
  settled: string[] = [];
  private open = new Map<string, UsageCounter[]>();
  private next = 1;

  private key(c: UsageCounterRef): string {
    return `${c.scope}|${c.subject ?? ""}|${c.period}`;
  }

  usedOf(c: UsageCounterRef): number {
    return this.used.get(this.key(c)) ?? 0;
  }

  of(op: UsageCall["op"]): UsageCall[] {
    return this.calls.filter((c) => c.op === op);
  }

  async reserve(counters: UsageCounter[]): Promise<UsageReserveResult> {
    this.calls.push({ op: "reserve", counters });
    if (this.reserveFails === "hang") return new Promise(() => {});
    if (this.reserveFails) throw this.reserveFails;
    const blockedIndex = counters.findIndex((c) => this.usedOf(c) + c.amount > c.limit);
    if (blockedIndex >= 0) return { ok: false, blockedIndex };
    for (const c of counters) this.used.set(this.key(c), this.usedOf(c) + c.amount);
    const reservationId = `res-${this.next++}`;
    this.open.set(reservationId, counters);
    return { ok: true, reservationId, used: counters.map((c) => this.usedOf(c)) };
  }

  async settle(reservationId: string, actualMicros: number): Promise<boolean> {
    this.calls.push({ op: "settle", reservationId, actualMicros });
    if (this.settleDelayMs) await new Promise((r) => setTimeout(r, this.settleDelayMs));
    if (this.settleFails) throw this.settleFails;
    const counters = this.open.get(reservationId);
    if (!counters) return false;
    this.open.delete(reservationId);
    for (const c of counters) if (c.money) this.used.set(this.key(c), this.usedOf(c) - c.amount + actualMicros);
    this.settled.push(reservationId);
    return true;
  }

  async release(reservationId: string): Promise<boolean> {
    this.calls.push({ op: "release", reservationId });
    if (this.releaseFails) throw this.releaseFails;
    const counters = this.open.get(reservationId);
    if (!counters) return false;
    this.open.delete(reservationId);
    for (const c of counters) this.used.set(this.key(c), this.usedOf(c) - c.amount);
    return true;
  }

  async read(counters: UsageCounterRef[]): Promise<number[]> {
    return counters.map((c) => this.usedOf(c));
  }
}
