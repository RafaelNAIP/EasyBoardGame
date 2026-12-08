import { APICallError, RetryError } from "ai";
import { FRIENDLY_ERRORS, friendlyErrors } from "./friendly-errors";

export { FRIENDLY_ERRORS };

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
  const msg = friendlyErrors(locale, provider);
  const err = RetryError.isInstance(error) ? error.lastError : error;
  if (err instanceof AnswerRefusedError) return msg.refused;

  if (APICallError.isInstance(err)) {
    const status = err.statusCode;
    if (status === 401) return msg.keyRejected;
    if (status === 402) return msg.noCredit;
    if (status === 403) return msg.forbidden;
    if (status === 404) return msg.modelNotFound;
    const body = err.responseBody ?? "";
    if (status === 429 && /credit_balance_exhausted|insufficient_quota/.test(body)) return msg.noCredit;
    if (status === 429) return msg.rateLimited;
    if (status === 529 || status === 503) return msg.overloaded;
    if (status === 400 && /credit balance/i.test(body)) return msg.noCredit;
    if (status === 400 && /API key not valid|API_KEY_INVALID/i.test(body)) return msg.keyRejected;
    return msg.generic;
  }

  if (typeof err === "object" && err !== null && "type" in err) {
    if (err.type === "rate_limit_error") return msg.rateLimited;
    if (err.type === "overloaded_error") return msg.overloaded;
    if (err.type === "authentication_error") return msg.keyRejected;
    if (err.type === "permission_error") return msg.forbidden;
    if (err.type === "billing_error") return msg.noCredit;
    if (err.type === "not_found_error") return msg.modelNotFound;
  }

  return msg.generic;
}
