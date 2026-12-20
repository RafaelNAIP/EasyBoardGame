import type { UIMessage } from "ai";

/**
 * Wire contract of POST /api/chat shared by the route and the chat screen. Dependency-free (the
 * route's own module is server-only, so the browser cannot import from it).
 */

/**
 * Header in which the browser sends the user's key (any provider: the model name says which one).
 * Never in the body or the URL.
 */
export const API_KEY_HEADER = "x-llm-key";

/** The text of a message: its text parts joined, anything else (reasoning, steps) left out. */
export function textOfParts(m: Pick<UIMessage, "parts">): string {
  return m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
}

/** GET path of the free test's balance (Phase G3). */
export const FREE_BALANCE_PATH = "/api/free";

/** Codes the balance can carry when the free test would say no: the same ones the chat's POST uses. */
export const FREE_BLOCK_CODES = [
  "free_person_limit",
  "free_ip_limit",
  "free_ip_unknown",
  "free_group_limit",
  "free_site_day_limit",
  "free_site_month_limit",
  "free_invite_unavailable",
] as const;
export type FreeBlockCode = (typeof FREE_BLOCK_CODES)[number];

/** Answer of GET /api/free: public numbers only (never an id, an IP, a hash or money). */
export type FreeBalance =
  | { enabled: false }
  | {
      enabled: true;
      /** Questions per day for this person (5, or 15 with an invite). */
      limit: number;
      questionsLeft: number;
      /** Present when the free test would refuse the next question. */
      code?: FreeBlockCode;
      /** ISO instant when the block lifts; absent when there is no date to give. */
      resetsAt?: string;
      /** The shop or community that offers the access; only present when it agreed to be named (G4). */
      inviteName?: string;
    };

/** Longest shop name the screen takes from the server (more is cut). */
export const INVITE_NAME_MAX = 80;

/** Reads a GET /api/free body. Anything odd means "off": the screen then behaves as it always did. */
export function parseFreeBalance(raw: unknown): FreeBalance {
  const off: FreeBalance = { enabled: false };
  if (typeof raw !== "object" || raw === null) return off;
  const b = raw as Record<string, unknown>;
  if (b.enabled !== true) return off;
  const { limit, questionsLeft, code, resetsAt, inviteName } = b;
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1) return off;
  if (typeof questionsLeft !== "number" || !Number.isInteger(questionsLeft) || questionsLeft < 0) return off;
  const out: FreeBalance = { enabled: true, limit, questionsLeft: Math.min(questionsLeft, limit) };
  if (code !== undefined) {
    if (!(FREE_BLOCK_CODES as readonly unknown[]).includes(code)) return off;
    out.code = code as FreeBlockCode;
  }
  if (resetsAt !== undefined) {
    if (typeof resetsAt !== "string" || Number.isNaN(Date.parse(resetsAt))) return off;
    out.resetsAt = resetsAt;
  }
  // The name is decoration: an odd value is dropped instead of turning the whole balance off.
  if (typeof inviteName === "string" && inviteName.trim() !== "") out.inviteName = inviteName.trim().slice(0, INVITE_NAME_MAX);
  return out;
}
