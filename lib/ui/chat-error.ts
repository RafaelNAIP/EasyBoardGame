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
  return fromJson !== undefined && KNOWN.has(fromJson) ? fromJson : friendlyErrors(locale).generic;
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
  try {
    const body: unknown = JSON.parse(raw);
    if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // not JSON
  }
  return undefined;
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
