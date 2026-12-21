import type { UsageCounter, UsageReserveResult } from "./ports";

/** Rules of the free test (Phase G, docs/PLANO-TESTE-GRATIS.md). Money in micro-dollars. */
export const FREE_LIMITS = {
  openPersonPerDay: 5,
  openIpPerDay: 20,
  openGroupMonthMicros: 2_000_000,
  invitePersonPerDay: 15,
  inviteMonthMicros: 1_500_000,
  siteDayMicros: 500_000,
  siteMonthMicros: 5_000_000,
} as const;

const ZONE = "America/Sao_Paulo";

export interface FreePeriod {
  key: string;
  endsAt: Date;
}

const dateParts = new Intl.DateTimeFormat("en-CA", {
  timeZone: ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function partsOf(at: Date): { y: number; m: number; d: number; ms: number } {
  const p = Object.fromEntries(dateParts.formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return { y: p.year!, m: p.month!, d: p.day!, ms: Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, p.second!) };
}

/** The instant when São Paulo's wall clock reads 00:00 of the given civil date (month 1-12, day may overflow). */
function midnightOf(y: number, m: number, d: number): Date {
  const wall = Date.UTC(y, m - 1, d);
  let guess = wall;
  // The offset is looked up at the guess itself; two rounds settle it even across a DST change.
  for (let i = 0; i < 2; i++) guess = wall - (partsOf(new Date(guess)).ms - guess);
  return new Date(guess);
}

const pad = (n: number) => String(n).padStart(2, "0");

/** The São Paulo day containing `at`: label "d:YYYY-MM-DD" and the instant it ends. */
export function saoPauloDay(at: Date): FreePeriod {
  const { y, m, d } = partsOf(at);
  return { key: `d:${y}-${pad(m)}-${pad(d)}`, endsAt: midnightOf(y, m, d + 1) };
}

/** The São Paulo month containing `at`: label "m:YYYY-MM" and the instant it ends. */
export function saoPauloMonth(at: Date): FreePeriod {
  const { y, m } = partsOf(at);
  return { key: `m:${y}-${pad(m)}`, endsAt: midnightOf(y, m + 1, 1) };
}

export interface FreeInvite {
  id: string;
  enabled: boolean;
  expiresAt: Date;
}

/** Who is asking. `invite` null = the open test. */
export interface FreeAsker {
  personId: string;
  ip: string | null;
  invite: FreeInvite | null;
}

export type FreeCounterReason = "person" | "ip" | "group" | "invite" | "site_day" | "site_month";

export interface FreeCounter extends UsageCounter {
  reason: FreeCounterReason;
}

export type FreePlan =
  | { ok: true; counters: FreeCounter[] }
  | { ok: false; reason: "invite_off" | "invite_expired" | "ip_unknown" };

/**
 * The counters one free question must reserve, in the order a block should be reported: person,
 * then IP (open test) or invite, then the site's day and month. `worstCaseMicros` is what the
 * money counters reserve until the real cost is known.
 */
export function planFreeTier(asker: FreeAsker, now: Date, worstCaseMicros: number): FreePlan {
  const day = saoPauloDay(now);
  const month = saoPauloMonth(now);
  const { invite } = asker;
  if (invite && !invite.enabled) return { ok: false, reason: "invite_off" };
  if (invite && now.getTime() >= invite.expiresAt.getTime()) return { ok: false, reason: "invite_expired" };
  // Without an IP the open test cannot count the second line of defense: never serve without counting.
  if (!invite && asker.ip === null) return { ok: false, reason: "ip_unknown" };

  const count = (reason: FreeCounterReason, scope: string, subject: string | null, limit: number): FreeCounter => ({
    reason, scope, subject, period: day.key, periodEnd: day.endsAt, limit, amount: 1, money: false,
  });
  const cash = (reason: FreeCounterReason, scope: string, subject: string | null, p: FreePeriod, limit: number): FreeCounter => ({
    reason, scope, subject, period: p.key, periodEnd: p.endsAt, limit, amount: worstCaseMicros, money: true,
  });

  const counters: FreeCounter[] = invite
    ? [
        count("person", "person", asker.personId, FREE_LIMITS.invitePersonPerDay),
        cash("invite", "invite", invite.id, month, FREE_LIMITS.inviteMonthMicros),
      ]
    : [
        count("person", "person", asker.personId, FREE_LIMITS.openPersonPerDay),
        count("ip", "ip", asker.ip, FREE_LIMITS.openIpPerDay),
        cash("group", "group", "open", month, FREE_LIMITS.openGroupMonthMicros),
      ];
  counters.push(
    cash("site_day", "site", null, day, FREE_LIMITS.siteDayMicros),
    cash("site_month", "site", null, month, FREE_LIMITS.siteMonthMicros),
  );
  return { ok: true, counters };
}

export type FreeDecision =
  | { allowed: true; questionsLeft: number }
  | { allowed: false; reason: FreeCounterReason; resetsAt: Date };

/** Questions the person still has today, from the counters sent and their use after (or without) this one. */
export function questionsLeft(counters: FreeCounter[], used: number[]): number {
  const i = counters.findIndex((c) => c.reason === "person");
  if (i < 0) throw new Error("plan has no person counter");
  return Math.max(0, counters[i]!.limit - used[i]!);
}

/**
 * How much of the site's month cap was already used before this question, in percent, from the use
 * after its reservation. Rounded down to one decimal. This question's worst case is left out: it is a
 * reservation, not money spent, and it would fire the 50% and 80% alerts early (Phase G5).
 */
export function siteMonthPercent(counters: FreeCounter[], used: number[]): number {
  const i = counters.findIndex((c) => c.reason === "site_month");
  if (i < 0) throw new Error("plan has no site month counter");
  const c = counters[i]!;
  return Math.floor((Math.max(0, used[i]! - c.amount) * 1000) / c.limit) / 10;
}

export interface FreeBalanceRead {
  /** Questions the person gets per day (5 open, 15 with an invite). */
  limit: number;
  questionsLeft: number;
  /** The first counter, in plan order, with no room for one more question; null = free to ask. */
  blocked: { reason: FreeCounterReason; resetsAt: Date } | null;
}

/**
 * The balance shown on the screen, from the counters of a plan and their current use, with the same
 * rule the reservation applies (`used + amount > limit` blocks). Plan with a tiny `worstCaseMicros`
 * (1): the real worst case of a question is only known with its manual, so the screen may say "free"
 * for a question that is then refused, never the other way around by much.
 */
export function freeBalance(counters: FreeCounter[], used: number[]): FreeBalanceRead {
  if (used.length !== counters.length) throw new Error("usage length does not match counters");
  const person = counters.find((c) => c.reason === "person");
  if (!person) throw new Error("plan has no person counter");
  const i = counters.findIndex((c, n) => used[n]! + c.amount > c.limit);
  const hit = i < 0 ? undefined : counters[i];
  return {
    limit: person.limit,
    questionsLeft: questionsLeft(counters, used),
    blocked: hit ? { reason: hit.reason, resetsAt: hit.periodEnd } : null,
  };
}

/** Turns the store's answer into the decision for the route and the screen. Fails closed on a bad index. */
export function decideFreeTier(counters: FreeCounter[], result: UsageReserveResult): FreeDecision {
  if (result.ok) return { allowed: true, questionsLeft: questionsLeft(counters, result.used) };
  const blocked = counters[result.blockedIndex];
  if (!blocked) throw new Error(`unknown blocked counter ${result.blockedIndex}`);
  return { allowed: false, reason: blocked.reason, resetsAt: blocked.periodEnd };
}
