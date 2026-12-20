import { inviteStatus, type Invite } from "../core/invite";
import { FREE_RESERVE_TIMEOUT_MS } from "../core/limits";
import type { InviteStore } from "../core/ports";
import { withTimeout } from "./free-chat";
import { readInviteId } from "./invite-cookie";

/** What the invite checks need: the store and the key that signs the cookie. */
export interface InviteDeps {
  invites: InviteStore;
  inviteKey: string;
}

export type InviteResolution =
  /** No (valid) invite cookie: the open test. A forged cookie lands here too. */
  | { kind: "none" }
  | { kind: "valid"; invite: Invite }
  /** A genuine cookie whose invite is off, expired or gone: the cookie should be deleted. */
  | { kind: "gone" }
  /** The database could not answer: the free test must fail closed. */
  | { kind: "error" };

/**
 * Who the invite cookie says the person is, checked against the database on EVERY request so that
 * turning an invite off works at once. Never throws; the reason of a failure only reaches the log
 * (the error's name only: its message may carry the connection string).
 */
export async function resolveInvite(
  deps: InviteDeps,
  cookieHeader: string | null,
  now: Date,
  timeoutMs: number = FREE_RESERVE_TIMEOUT_MS,
): Promise<InviteResolution> {
  const id = readInviteId(cookieHeader, deps.inviteKey);
  if (!id) return { kind: "none" };
  try {
    const invite = await withTimeout(deps.invites.findById(id), timeoutMs);
    return invite && inviteStatus(invite, now) === "ok" ? { kind: "valid", invite } : { kind: "gone" };
  } catch (err) {
    console.error("[free] conferência do convite falhou", err instanceof Error ? err.name : "erro");
    return { kind: "error" };
  }
}
