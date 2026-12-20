import { inviteCookieMaxAgeSeconds } from "../core/invite";
import { readCookie, sign, verifiedId } from "./free-person";

/** Name of the cookie that holds the invite the person came in with (Phase G4). */
export const INVITE_COOKIE_NAME = "rb_invite";

const base = (secure: boolean) => ["HttpOnly", "SameSite=Lax", "Path=/", ...(secure ? ["Secure"] : [])];

/**
 * The Set-Cookie value that stores the invite's ID (never the code), signed with the invite key.
 * It lives 35 days at most and never past the invite's own expiry; null when nothing is left to live.
 */
export function inviteCookieFor(
  invite: { id: string; expiresAt: Date },
  now: Date,
  inviteKey: string,
  opts: { secure: boolean },
): string | null {
  const maxAge = inviteCookieMaxAgeSeconds(invite.expiresAt, now);
  if (maxAge < 1) return null;
  return [`${INVITE_COOKIE_NAME}=${invite.id}.${sign(invite.id, inviteKey)}`, ...base(opts.secure), `Max-Age=${maxAge}`].join("; ");
}

/** The invite id in the Cookie header, only if its signature holds; null otherwise (forged, other key, missing). */
export function readInviteId(cookieHeader: string | null, inviteKey: string): string | null {
  return verifiedId(readCookie(cookieHeader, INVITE_COOKIE_NAME), inviteKey);
}

/** Set-Cookie value that deletes the invite cookie (same name, path and flags, Max-Age=0). */
export function clearInviteCookie(opts: { secure: boolean }): string {
  return [`${INVITE_COOKIE_NAME}=`, ...base(opts.secure), "Max-Age=0"].join("; ");
}
