import { APICallError, RetryError } from "ai";
import { friendlyErrors, type FriendlyErrorKey } from "./friendly-errors";

/**
 * The model refused to answer (F9): finishReason "content-filter" (Anthropic's stop_reason
 * "refusal", OpenAI's and Gemini's content filters). handleChat puts it in the stream as an error.
 */
export class AnswerRefusedError extends Error {
  constructor() {
    super("model refused to answer (content-filter)");
    this.name = "AnswerRefusedError";
  }
}

/**
 * Turns a provider error into a friendly message:
 * - APICallError: 401 → key rejected; 402 → no credit; 403 → no permission;
 *   404 → model doesn't exist (the user picks the model, F10); 429 → rate limit;
 *   529/503 → overloaded; 400 with "credit balance" in the body → no credit (that's how
 *   Anthropic reports that the credits ran out);
 * - RetryError (the SDK ran out of retries) → looks at the last error;
 * - error in the middle of Anthropic's stream ({ type: "overloaded_error" | "rate_limit_error" |
 *   "authentication_error" | "permission_error" | "billing_error" }).
 * - OpenAI reports "no credit" as a 429 (credit_balance_exhausted / insufficient_quota), and Gemini
 *   rejects a bad key with a 400 "API key not valid" / API_KEY_INVALID (Phase P).
 * Anything else → generic. The error content is never passed on.
 * `locale` is the site language (Phase L); unknown → pt-BR. `provider` picks the version of the
 * messages that name the provider (Phase P); unknown → Anthropic.
 */
export function friendlyErrorMessage(error: unknown, locale?: unknown, provider?: unknown): string {
  return friendlyErrors(locale, provider)[friendlyErrorKind(error)];
}

/**
 * The kind of a provider error, which is the key of its friendly message. The mapping lives here;
 * friendlyErrorMessage only picks the text of that key in the site language and provider.
 */
export function friendlyErrorKind(error: unknown): FriendlyErrorKey {
  const err = RetryError.isInstance(error) ? error.lastError : error;
  if (err instanceof AnswerRefusedError) return "refused";

  if (APICallError.isInstance(err)) {
    const status = err.statusCode;
    if (status === 401) return "keyRejected";
    if (status === 402) return "noCredit";
    if (status === 403) return "forbidden";
    if (status === 404) return "modelNotFound";
    const body = err.responseBody ?? "";
    if (status === 429 && /credit_balance_exhausted|insufficient_quota/.test(body)) return "noCredit";
    if (status === 429) return "rateLimited";
    if (status === 529 || status === 503) return "overloaded";
    if (status === 400 && /credit balance/i.test(body)) return "noCredit";
    if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(body)) return "keyRejected";
    return "generic";
  }

  if (typeof err === "object" && err !== null && "type" in err) {
    if (err.type === "rate_limit_error") return "rateLimited";
    if (err.type === "overloaded_error") return "overloaded";
    if (err.type === "authentication_error") return "keyRejected";
    if (err.type === "permission_error") return "forbidden";
    if (err.type === "billing_error") return "noCredit";
    if (err.type === "not_found_error") return "modelNotFound";
  }

  return "generic";
}

/** Kinds that reveal something about the owner's account: the free test never shows them. */
const FREE_HIDDEN_KINDS: ReadonlySet<FriendlyErrorKey> = new Set<FriendlyErrorKey>([
  "keyRejected",
  "noCredit",
  "forbidden",
  "modelNotFound",
]);

/** The 400 Anthropic sends when a monthly spend limit was reached: the workspace's or the whole account's. */
const SPEND_LIMIT = /specified (?:workspace )?API usage limits/i;

function hitSpendLimit(error: unknown): boolean {
  const err = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(err)) return SPEND_LIMIT.test(err.responseBody ?? "") || SPEND_LIMIT.test(err.message);
  if (typeof err === "object" && err !== null) {
    try {
      return SPEND_LIMIT.test(JSON.stringify(err));
    } catch {
      return false;
    }
  }
  return false;
}

/**
 * Like friendlyErrorKind, for an answer served by the free test (Phase G2). A rejected key, no
 * credit, no permission, a missing model and a monthly spend limit are all the owner's problem:
 * the person only hears "the free test is unavailable now". The rest keeps its own text.
 */
export function freeErrorKind(error: unknown): FriendlyErrorKey {
  const kind = friendlyErrorKind(error);
  return FREE_HIDDEN_KINDS.has(kind) || hitSpendLimit(error) ? "freeUnavailable" : kind;
}

/** The message of a provider error on the free test, in the site language. */
export function freeFriendlyErrorMessage(error: unknown, locale?: unknown): string {
  return friendlyErrors(locale, "anthropic")[freeErrorKind(error)];
}
