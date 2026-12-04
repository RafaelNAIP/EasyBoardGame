import { FRIENDLY_ERRORS_BY_LOCALE, friendlyErrors } from "../llm/friendly-errors";

/** Friendly messages in every language: any of them is passed through as is. */
const KNOWN = new Set<string>(Object.values(FRIENDLY_ERRORS_BY_LOCALE).flatMap((set) => Object.values(set)));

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
