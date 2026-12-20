import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { FREE_COOKIE_MAX_AGE_SECONDS } from "../core/limits";

/** Name of the cookie that holds the anonymous person of the free test. */
export const FREE_COOKIE_NAME = "rb_free";

const ID_FORMAT = /^[A-Za-z0-9_-]{22}$/;
const hmac = (key: string, data: string) => createHmac("sha256", key).update(data);

/**
 * The keys derived from FREE_TIER_SECRET, one per purpose (domain separation): a signature
 * made for one purpose can never be mistaken for another (person cookie, counter hash, invite cookie).
 */
export function freeKeys(secret: string): { cookie: string; counters: string; invite: string } {
  return {
    cookie: hmac(secret, "rulebot/free-tier/cookie/v1").digest("hex"),
    counters: hmac(secret, "rulebot/free-tier/counters/v1").digest("hex"),
    invite: hmac(secret, "rulebot/free-tier/invite/v1").digest("hex"),
  };
}

export function sign(id: string, cookieKey: string): string {
  return hmac(cookieKey, id).digest("base64url");
}

export function readCookie(header: string | null, name: string): string | null {
  for (const pair of (header ?? "").split(";")) {
    const eq = pair.indexOf("=");
    if (eq > 0 && pair.slice(0, eq).trim() === name) return pair.slice(eq + 1).trim();
  }
  return null;
}

/** Id of the cookie if its signature holds (compared in constant time), else null. */
export function verifiedId(value: string | null, cookieKey: string): string | null {
  if (!value) return null;
  const dot = value.indexOf(".");
  if (dot < 0) return null;
  const id = value.slice(0, dot);
  const given = Buffer.from(value.slice(dot + 1));
  const expected = Buffer.from(sign(id, cookieKey));
  if (!ID_FORMAT.test(id) || given.length !== expected.length) return null;
  return timingSafeEqual(given, expected) ? id : null;
}

/** Who the Cookie header says, only looking: null without a valid cookie. Never makes or renews one. */
export function readPerson(cookieHeader: string | null, cookieKey: string): string | null {
  return verifiedId(readCookie(cookieHeader, FREE_COOKIE_NAME), cookieKey);
}

export interface Person {
  personId: string;
  /** The Set-Cookie header value to send, or null when the cookie was valid and stays. */
  setCookie: string | null;
}

/**
 * Who is asking, from the request's Cookie header. A valid cookie keeps its id; a missing or forged
 * one gets a fresh random id and the Set-Cookie that stores it (HttpOnly, SameSite=Lax, 35 days,
 * Secure in production).
 */
export function identifyPerson(cookieHeader: string | null, cookieKey: string, opts: { secure: boolean }): Person {
  const known = verifiedId(readCookie(cookieHeader, FREE_COOKIE_NAME), cookieKey);
  if (known) return { personId: known, setCookie: null };
  const id = randomBytes(16).toString("base64url");
  const attrs = ["HttpOnly", "SameSite=Lax", "Path=/", `Max-Age=${FREE_COOKIE_MAX_AGE_SECONDS}`, ...(opts.secure ? ["Secure"] : [])];
  return { personId: id, setCookie: [`${FREE_COOKIE_NAME}=${id}.${sign(id, cookieKey)}`, ...attrs].join("; ") };
}
