import { FREE_BLOCK_CODES, type FreeBlockCode } from "../core/api";
import {
  ALL_FRIENDLY_MESSAGES,
  friendlyErrorKey,
  friendlyErrors,
  type FriendlyErrorKey,
} from "../llm/friendly-errors";

/** Friendly messages in every language and for every provider: any of them is passed through as is. */
const KNOWN = new Set<string>(ALL_FRIENDLY_MESSAGES);

/**
 * Message the screen shows for a useChat error.
 * - Error mid-stream: the server already sent one of the FRIENDLY_ERRORS (F4) → passed through as is.
 * - HTTP error: the transport puts the raw JSON body in `message`. If the `error` field is one of the
 *   FRIENDLY_ERRORS (F10's key 401), shows it; otherwise (400/404/500) → generic.
 * - Network or anything else → generic, in the site language (`locale`, Phase L).
 */
export function chatErrorMessage(error: unknown, locale?: string): string {
  const msg = error instanceof Error ? error.message.trim() : "";
  if (KNOWN.has(msg)) return msg;
  const fromJson = jsonErrorField(msg);
  if (fromJson !== undefined && KNOWN.has(fromJson)) return fromJson;
  // The free test's blocks carry a message the server wrote in the site language, with the date in it.
  const code = jsonField(msg, "code");
  if (fromJson !== undefined && typeof code === "string" && isFreeBlockCode(code)) return fromJson;
  return friendlyErrors(locale).generic;
}

/**
 * Kind of a useChat error for the analytics (Phase M): the friendly message's key, found the same
 * way as chatErrorMessage. Any unknown text → "generic": the text itself never leaves the page.
 */
export function chatErrorKind(error: unknown): FriendlyErrorKey {
  const msg = error instanceof Error ? error.message.trim() : "";
  const fromJson = jsonErrorField(msg);
  return friendlyErrorKey(msg) ?? (fromJson !== undefined ? friendlyErrorKey(fromJson) : undefined) ?? "generic";
}

function jsonErrorField(raw: string): string | undefined {
  const error = jsonField(raw, "error");
  return typeof error === "string" ? error : undefined;
}

/** A field of the JSON body the transport leaves in an HTTP error's message, or undefined. */
function jsonField(raw: string, name: string): unknown {
  try {
    const body: unknown = JSON.parse(raw);
    if (typeof body === "object" && body !== null && name in body) return (body as Record<string, unknown>)[name];
  } catch {
    // not JSON
  }
  return undefined;
}

function isFreeBlockCode(code: string): code is FreeBlockCode {
  return (FREE_BLOCK_CODES as readonly string[]).includes(code);
}

/** Blocks the screen shows as the limit card (the others are errors with the key shortcut). */
const LIMIT_CODES: ReadonlySet<string> = new Set<FreeBlockCode>([
  "free_person_limit",
  "free_ip_limit",
  "free_group_limit",
  "free_site_day_limit",
  "free_site_month_limit",
]);

/**
 * The free test's 429 for a useChat error: its code and, when valid, when it lifts (ISO). Only the
 * limits that become the card; undefined for any other error.
 */
export function freeBlockOf(error: unknown): { code: FreeBlockCode; resetsAt?: string } | undefined {
  const raw = error instanceof Error ? error.message.trim() : "";
  const code = jsonField(raw, "code");
  if (typeof code !== "string" || !LIMIT_CODES.has(code) || !isFreeBlockCode(code)) return undefined;
  const resetsAt = jsonField(raw, "resetsAt");
  const valid = typeof resetsAt === "string" && !Number.isNaN(Date.parse(resetsAt));
  return { code, ...(valid ? { resetsAt } : {}) };
}

/** The free test's block code of a useChat error, any of them, for the analytics; undefined for other errors. */
export function freeCodeOf(error: unknown): FreeBlockCode | undefined {
  const code = jsonField(error instanceof Error ? error.message.trim() : "", "code");
  return typeof code === "string" && isFreeBlockCode(code) ? code : undefined;
}

/** Free-test errors that are not the limit card but still lead to the person's own key. */
const FREE_KEY_CODES: ReadonlySet<string> = new Set(["free_ip_unknown", "free_invite_unavailable", "free_unavailable", "free_input_too_large"]);
const FREE_KEY_KINDS: ReadonlySet<FriendlyErrorKey> = new Set<FriendlyErrorKey>(["freeUnavailable", "freeTooLarge"]);

/** Does this useChat error get the shortcut to the key panel? A key error, or a free-test one the own key gets around. */
export function chatErrorOffersKey(error: unknown): boolean {
  const kind = chatErrorKind(error);
  if (isKeyErrorKind(kind) || FREE_KEY_KINDS.has(kind)) return true;
  const raw = error instanceof Error ? error.message.trim() : "";
  const code = jsonField(raw, "code");
  return typeof code === "string" && FREE_KEY_CODES.has(code);
}

/** Errors the key and model panel can fix: the chat offers to open it (V3). */
const KEY_ERROR_KINDS: ReadonlySet<FriendlyErrorKey> = new Set<FriendlyErrorKey>([
  "missingKey",
  "invalidKey",
  "keyRejected",
  "forbidden",
  "modelNotFound",
  "invalidModel",
  "modelNeedsOwnKey",
  "noCredit",
]);

export function isKeyErrorKind(kind: FriendlyErrorKey | undefined): boolean {
  return kind !== undefined && KEY_ERROR_KINDS.has(kind);
}
