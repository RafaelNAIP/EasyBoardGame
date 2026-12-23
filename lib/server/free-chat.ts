import type { FreeBlockCode } from "../core/api";
import { decideFreeTier, planFreeTier, siteMonthPercent, type FreeAsker, type FreeCounterReason } from "../core/free-tier";
import type { RateLimiter, UsageStore } from "../core/ports";
import type { Retriever } from "../core/retriever";
import { FREE_RESERVE_TIMEOUT_MS } from "../core/limits";
import { freeBlockMessage, friendlyErrors, type FreeBlockReason } from "../llm/friendly-errors";
import { loggableError } from "./log";

/** What the free test needs inside the chat handler (Phase G2). The container builds it. */
export interface FreeDeps {
  usage: UsageStore;
  /** What this free question reads: the whole manual or RAG, as the route chose (chooseRetrieval). */
  retriever: Retriever;
  /** Only with RAG: the per-IP limit of searches. Not one of the free test's counters. */
  embeddingLimiter?: RateLimiter;
  /** Past this the reservation counts as failed (fail closed). Default: FREE_RESERVE_TIMEOUT_MS. */
  reserveTimeoutMs?: number;
}

/** Who asks. `invite` stays null until the invites exist (G4). */
export type FreeAsk = Pick<FreeAsker, "personId" | "invite">;

/** Stable machine-readable code of each block, for the screen (G3). */
export const BLOCK_CODES: Record<FreeBlockReason, FreeBlockCode> = {
  person: "free_person_limit",
  ip: "free_ip_limit",
  ip_unknown: "free_ip_unknown",
  group: "free_group_limit",
  invite: "free_group_limit",
  site_day: "free_site_day_limit",
  site_month: "free_site_month_limit",
  invite_off: "free_invite_unavailable",
  invite_expired: "free_invite_unavailable",
};

function blocked(locale: unknown, reason: FreeBlockReason, resetsAt: Date | null, now: Date): Response {
  const body = {
    code: BLOCK_CODES[reason],
    error: freeBlockMessage(locale, reason, resetsAt),
    ...(resetsAt ? { resetsAt: resetsAt.toISOString() } : {}),
  };
  const retryAfter = resetsAt ? Math.max(1, Math.ceil((resetsAt.getTime() - now.getTime()) / 1000)) : null;
  return Response.json(body, { status: 429, ...(retryAfter ? { headers: { "Retry-After": String(retryAfter) } } : {}) });
}

/** 503: the free test cannot count, so it does not serve (never "free for all when the database is down"). */
export function freeUnavailableResponse(locale: unknown): Response {
  return Response.json({ code: "free_unavailable", error: friendlyErrors(locale).freeUnavailable }, { status: 503 });
}

function tooLargeResponse(locale: unknown): Response {
  return Response.json({ code: "free_input_too_large", error: friendlyErrors(locale).freeTooLarge }, { status: 422 });
}

export type FreeReservation =
  | { ok: true; reservationId: string; questionsLeft: number; monthPercent: number }
  | { ok: false; response: Response };

/** Rejects after `ms` (and frees the timer when the work finishes first). */
export function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("free tier reservation timed out")), ms);
  });
  return Promise.race([work, timeout]).finally(() => clearTimeout(timer));
}

export interface ReserveInput {
  deps: FreeDeps;
  ask: FreeAsk;
  ip: string | null;
  now: Date;
  /** Worst-case cost in micro-dollars, or null when the request is too big to serve. */
  worstCase: number | null;
  locale: unknown;
  /** The free key, only to clean it out of the log. */
  apiKey: string;
}

/**
 * Reserves one free question (the person's, the group's and the site's counters, all or nothing)
 * BEFORE the model is called. Anything that is not a clear "yes" is a refusal: blocked (429), too
 * big (422) or unable to count (503).
 */
export async function reserveFreeQuestion(input: ReserveInput): Promise<FreeReservation> {
  const { deps, ask, ip, now, worstCase, locale, apiKey } = input;
  if (worstCase === null) return { ok: false, response: tooLargeResponse(locale) };
  const plan = planFreeTier({ personId: ask.personId, ip, invite: ask.invite }, now, worstCase);
  if (!plan.ok) {
    const reason: FreeBlockReason = plan.reason;
    return { ok: false, response: blocked(locale, reason, null, now) };
  }
  try {
    const result = await withTimeout(deps.usage.reserve(plan.counters), deps.reserveTimeoutMs ?? FREE_RESERVE_TIMEOUT_MS);
    const decision = decideFreeTier(plan.counters, result);
    if (!decision.allowed) {
      const reason: FreeCounterReason = decision.reason;
      return { ok: false, response: blocked(locale, reason, decision.resetsAt, now) };
    }
    if (!result.ok) throw new Error("reserve answer does not match its decision");
    return { ok: true, reservationId: result.reservationId, questionsLeft: decision.questionsLeft, monthPercent: siteMonthPercent(plan.counters, result.used) };
  } catch (err) {
    console.error("[api/chat] teste grátis: reserva falhou", loggableError(err, apiKey));
    return { ok: false, response: freeUnavailableResponse(locale) };
  }
}

/** How a reservation is closed. Neither ever throws: a failure only reaches the (cleaned) log. */
export interface ReservationEnd {
  /** Swaps the reserved worst case for the real cost. null (cost unknown) leaves the reservation as it is. */
  settle(actualMicros: number | null): Promise<void>;
  /** Gives the whole question back (provider error before any content). */
  release(): Promise<void>;
}

export function reservationEnd(usage: UsageStore, reservationId: string, apiKey: string): ReservationEnd {
  const guard = async (what: string, work: () => Promise<unknown>) => {
    try {
      await work();
    } catch (err) {
      console.error(`[api/chat] teste grátis: ${what} falhou`, loggableError(err, apiKey));
    }
  };
  return {
    settle: (micros) => (micros === null ? Promise.resolve() : guard("settle", () => usage.settle(reservationId, micros))),
    release: () => guard("release", () => usage.release(reservationId)),
  };
}
