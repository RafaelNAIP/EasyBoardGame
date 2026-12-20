import { hashInviteCode, isInviteCodeFormat } from "./invite-code";
import { inviteStatus } from "../core/invite";
import { FREE_RESERVE_TIMEOUT_MS } from "../core/limits";
import { routing, type Locale } from "../../i18n/routing";
import type { Container } from "./container";
import { withTimeout } from "./free-chat";
import { inviteCookieFor } from "./invite-cookie";

/**
 * Headers of every answer of the link: never stored, never indexed. The code cannot leak through a
 * Referer because the address is never a page: the answer is a redirect, so nothing loads at it and no
 * later request has it as referrer. Referrer-Policy here is a second line; next.config.ts sets a global
 * Referrer-Policy that wins on the wire, which is fine for the same reason.
 */
const PRIVATE_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "Referrer-Policy": "no-referrer",
} as const;

function cookieValue(header: string | null, name: string): string | null {
  for (const pair of (header ?? "").split(";")) {
    const eq = pair.indexOf("=");
    if (eq > 0 && pair.slice(0, eq).trim() === name) return pair.slice(eq + 1).trim();
  }
  return null;
}

/** The site language for this person: the switcher's cookie, then Accept-Language, then the default. */
function pickLocale(headers: Headers): Locale {
  const saved = cookieValue(headers.get("cookie"), "NEXT_LOCALE");
  const known = routing.locales.find((l) => l === saved);
  if (known) return known;
  const asked = (headers.get("accept-language") ?? "")
    .split(",")
    .map((part, i) => {
      const [tag = "", ...params] = part.trim().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.trim().slice(2) ?? 1);
      return { tag: tag.trim().toLowerCase(), q: Number.isFinite(q) ? q : 0, i };
    })
    .filter((x) => x.tag !== "" && x.q > 0)
    .sort((a, b) => b.q - a.q || a.i - b.i);
  for (const { tag } of asked) {
    const match = routing.locales.find((l) => l.toLowerCase() === tag || l.toLowerCase().split("-")[0] === tag.split("-")[0]);
    if (match) return match;
  }
  return routing.defaultLocale;
}

function redirect(location: string, setCookie?: string): Response {
  const headers = new Headers({ ...PRIVATE_HEADERS, Location: location });
  if (setCookie) headers.append("Set-Cookie", setCookie);
  return new Response(null, { status: 303, headers });
}

/**
 * GET /convite/<code> (Phase G4). Trades the code for the signed cookie that holds the invite's ID and
 * sends the person to the catalog. It spends no question and keeps nothing of the code. Every failure
 * (unknown, expired, off, bad shape, free test off, database down) gives the SAME answer: the catalog
 * with a short notice, so the page cannot be used to guess which codes exist. The code is never logged.
 */
export async function openInviteLink(
  code: string,
  headers: Headers,
  free: Container["free"],
  now: Date,
  opts: { secure: boolean; timeoutMs?: number },
): Promise<Response> {
  const base = `/${pickLocale(headers)}`;
  const failed = () => redirect(`${base}?convite=invalido`);
  if (!free || !isInviteCodeFormat(code)) return failed();
  try {
    const invite = await withTimeout(free.invites.findByCodeHash(hashInviteCode(code)), opts.timeoutMs ?? FREE_RESERVE_TIMEOUT_MS);
    if (!invite || inviteStatus(invite, now) !== "ok") return failed();
    const cookie = inviteCookieFor(invite, now, free.inviteKey, { secure: opts.secure });
    return cookie ? redirect(base, cookie) : failed();
  } catch (err) {
    // Only the error's name: its message could carry the connection string.
    console.error("[convite] falha ao abrir o link", err instanceof Error ? err.name : "erro");
    return failed();
  }
}
