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
