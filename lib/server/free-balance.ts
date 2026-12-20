import { FREE_RESERVE_TIMEOUT_MS } from "../core/limits";
import { FREE_LIMITS, freeBalance, planFreeTier, type FreeInvite } from "../core/free-tier";
import type { FreeBalance } from "../core/api";
import type { UsageStore } from "../core/ports";
import { BLOCK_CODES, withTimeout } from "./free-chat";
import { readPerson } from "./free-person";

/** What the balance needs from the free test: the counters and the key that checks the cookie. */
export interface FreeBalanceDeps {
  usage: UsageStore;
  cookieKey: string;
}

/** Stands for "no cookie": real ids are 22 characters of base64url, so it never matches a stored counter (used 0). */
const NOBODY = "-";

/**
 * Read-only balance of the free test (Phase G3): the same counters and limits as a reservation
 * (`planFreeTier`), only looked at. It never reserves, never calls the model and never makes a
 * cookie: someone without a valid cookie sees the full limit. Free off, a database error or a slow
 * database all answer `{ enabled: false }` (the screen then behaves as before); the reason only
 * reaches the log. The body has no id, IP, hash or money.
 */
export async function readFreeBalance(
  free: FreeBalanceDeps | undefined,
  who: {
    cookie: string | null;
    ip: string | null;
    /** The valid invite of this person (Phase G4), already checked by the route; null = the open test. */
    invite?: FreeInvite | null;
    /** The shop's name, only when it agreed to show it. */
    inviteName?: string;
  },
  now: Date,
  timeoutMs: number = FREE_RESERVE_TIMEOUT_MS,
): Promise<FreeBalance> {
  if (!free) return { enabled: false };
  const personId = readPerson(who.cookie, free.cookieKey);
  // 1 micro-dollar stands for the worst case, which depends on a manual this read does not load.
  const plan = planFreeTier({ personId: personId ?? NOBODY, ip: who.ip, invite: who.invite ?? null }, now, 1);
  try {
    if (!plan.ok) {
      // Nothing can be counted (the open test without a known IP): the same block the POST gives.
      return { enabled: true, limit: FREE_LIMITS.openPersonPerDay, questionsLeft: FREE_LIMITS.openPersonPerDay, code: BLOCK_CODES[plan.reason] };
    }
    const refs = plan.counters.map(({ scope, subject, period }) => ({ scope, subject, period }));
    const used = await withTimeout(free.usage.read(refs), timeoutMs);
    const read = freeBalance(plan.counters, used);
    return {
      enabled: true,
      limit: read.limit,
      questionsLeft: read.questionsLeft,
      ...(who.inviteName ? { inviteName: who.inviteName } : {}),
      ...(read.blocked
        ? { code: BLOCK_CODES[read.blocked.reason], resetsAt: read.blocked.resetsAt.toISOString() }
        : {}),
    };
  } catch (err) {
    // Only the error's name: its message may carry the connection string.
    console.error("[api/free] leitura do saldo falhou", err instanceof Error ? err.name : "erro");
    return { enabled: false };
  }
}
