import { APICallError, RetryError } from "ai";
import { FRIENDLY_ERRORS } from "./friendly-errors";

export { FRIENDLY_ERRORS };

/**
 * Turns a provider error into a friendly message:
 * - APICallError: 401 → key rejected; 402 → no credit; 403 → no permission;
 *   404 → model doesn't exist (the user picks the model, F10); 429 → rate limit;
 *   529/503 → overloaded; 400 with "credit balance" in the body → no credit (that's how
 *   Anthropic reports that the credits ran out);
 * - RetryError (the SDK ran out of retries) → looks at the last error;
 * - error in the middle of Anthropic's stream ({ type: "overloaded_error" | "rate_limit_error" |
 *   "authentication_error" | "permission_error" | "billing_error" }).
 * Anything else → generic. The error content is never passed on.
 */
export function friendlyErrorMessage(error: unknown): string {
  const err = RetryError.isInstance(error) ? error.lastError : error;

  if (APICallError.isInstance(err)) {
    const status = err.statusCode;
    if (status === 401) return FRIENDLY_ERRORS.keyRejected;
    if (status === 402) return FRIENDLY_ERRORS.noCredit;
    if (status === 403) return FRIENDLY_ERRORS.forbidden;
    if (status === 404) return FRIENDLY_ERRORS.modelNotFound;
    if (status === 429) return FRIENDLY_ERRORS.rateLimited;
    if (status === 529 || status === 503) return FRIENDLY_ERRORS.overloaded;
    if (status === 400 && /credit balance/i.test(err.responseBody ?? "")) return FRIENDLY_ERRORS.noCredit;
    return FRIENDLY_ERRORS.generic;
  }

  if (typeof err === "object" && err !== null && "type" in err) {
    if (err.type === "rate_limit_error") return FRIENDLY_ERRORS.rateLimited;
    if (err.type === "overloaded_error") return FRIENDLY_ERRORS.overloaded;
    if (err.type === "authentication_error") return FRIENDLY_ERRORS.keyRejected;
    if (err.type === "permission_error") return FRIENDLY_ERRORS.forbidden;
    if (err.type === "billing_error") return FRIENDLY_ERRORS.noCredit;
    if (err.type === "not_found_error") return FRIENDLY_ERRORS.modelNotFound;
  }

  return FRIENDLY_ERRORS.generic;
}
