import { APICallError, RetryError } from "ai";
import { FRIENDLY_ERRORS } from "./friendly-errors";

export { FRIENDLY_ERRORS };

/**
 * Traduz um erro do provedor numa mensagem amigável:
 * - APICallError com status 429 → limite; 529/503 → sobrecarga;
 * - RetryError (SDK esgotou os retries) → olha o último erro;
 * - erro no meio do stream da Anthropic ({ type: "overloaded_error" | "rate_limit_error" }).
 * Qualquer outra coisa → genérica. O conteúdo do erro nunca é repassado.
 */
export function friendlyErrorMessage(error: unknown): string {
  const err = RetryError.isInstance(error) ? error.lastError : error;

  if (APICallError.isInstance(err)) {
    if (err.statusCode === 429) return FRIENDLY_ERRORS.rateLimited;
    if (err.statusCode === 529 || err.statusCode === 503) return FRIENDLY_ERRORS.overloaded;
    return FRIENDLY_ERRORS.generic;
  }

  if (typeof err === "object" && err !== null && "type" in err) {
    if (err.type === "rate_limit_error") return FRIENDLY_ERRORS.rateLimited;
    if (err.type === "overloaded_error") return FRIENDLY_ERRORS.overloaded;
  }

  return FRIENDLY_ERRORS.generic;
}
