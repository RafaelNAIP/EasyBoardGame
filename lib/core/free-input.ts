import { FREE_INPUT_SLACK_TOKENS, FREE_MAX_HISTORY_CHARS, FREE_MAX_OUTPUT_TOKENS } from "./limits";
import { worstCaseMicros } from "./micro-usd";

/** The only model of the free test, whatever the server is configured with. */
export const FREE_MODEL = "claude-haiku-5-5";

/** The only effort of the free test. */
export const FREE_EFFORT = "low";

/** A message of the conversation as the browser sends it; only its text parts are ever trusted. */
export interface HistoryLike {
  role: string;
  parts: readonly unknown[];
}

function textOf(part: unknown): string | null {
  if (typeof part !== "object" || part === null) return null;
  const p = part as { type?: unknown; text?: unknown };
  return p.type === "text" && typeof p.text === "string" ? p.text : null;
}

function textLength(m: HistoryLike): number {
  return m.parts.reduce<number>((n, p) => n + (textOf(p)?.length ?? 0), 0);
}

/**
 * The history the free test sends to the model. It comes from the browser, so it is not trusted:
 *   - only text parts stay (a forged file or image would turn into tokens the owner pays for);
 *   - the total is at most FREE_MAX_HISTORY_CHARS, dropping the oldest messages first;
 *   - the current question (the last user message) is never dropped, and ends the history;
 *   - the result starts at a user message.
 */
export function freeHistory<M extends HistoryLike>(messages: readonly M[]): M[] {
  const textOnly = messages
    .map((m) => ({ ...m, parts: m.parts.flatMap((p) => (textOf(p) === null ? [] : [{ type: "text", text: textOf(p)! }])) }))
    .filter((m) => m.parts.length > 0) as M[];
  let current = textOnly.length - 1;
  while (current >= 0 && textOnly[current]!.role !== "user") current--;
  if (current < 0) return [];

  let budget = FREE_MAX_HISTORY_CHARS - textLength(textOnly[current]!);
  let start = current;
  for (let i = current - 1; i >= 0; i--) {
    const size = textLength(textOnly[i]!);
    if (size > budget) break;
    budget -= size;
    start = i;
  }
  // Anything after the current question is dropped too: it would escape the budget.
  const kept = textOnly.slice(start, current + 1);
  const firstUser = kept.findIndex((m) => m.role === "user");
  return kept.slice(firstUser);
}

const encoder = new TextEncoder();

/** UTF-8 bytes of the text parts of a history (the free test counts one token per byte of it). */
export function historyBytes(messages: readonly HistoryLike[]): number {
  return messages.reduce(
    (total, m) => total + m.parts.reduce<number>((n, p) => n + encoder.encode(textOf(p) ?? "").length, 0),
    0,
  );
}

/**
 * Input tokens of one free request, estimated on the pessimistic side:
 * our own text (system prompt and manual block) at 2 characters per token, rounded up (the 6: Siege
 * measured 2.2); the history at 1 token per byte, because whoever sends it is not trusted; plus a
 * small fixed margin.
 */
export function freeInputTokens(input: { systemChars: number; historyBytes: number }): number {
  return Math.ceil(input.systemChars / 2) + input.historyBytes + FREE_INPUT_SLACK_TOKENS;
}

/**
 * Worst-case cost in micro-dollars of one free request, reserved before the model is called.
 * null = above 100k input tokens (Haiku 5.5 bills 5x more there): the request is not served.
 */
export function freeWorstCase(input: { systemChars: number; historyBytes: number }): number | null {
  return worstCaseMicros(FREE_MODEL, freeInputTokens(input), FREE_MAX_OUTPUT_TOKENS);
}
