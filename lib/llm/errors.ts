import { APICallError, RetryError } from "ai";
import { FRIENDLY_ERRORS } from "./friendly-errors";

export { FRIENDLY_ERRORS };

/**
 * Traduz um erro do provedor numa mensagem amigável:
 * - APICallError: 401 → chave recusada; 402 → sem saldo; 403 → sem permissão;
 *   404 → modelo não existe (a pessoa escolhe o modelo, F10); 429 → limite;
 *   529/503 → sobrecarga; 400 com "credit balance" no corpo → sem saldo (é assim que a
 *   Anthropic avisa que acabaram os créditos);
 * - RetryError (SDK esgotou os retries) → olha o último erro;
 * - erro no meio do stream da Anthropic ({ type: "overloaded_error" | "rate_limit_error" |
 *   "authentication_error" | "permission_error" | "billing_error" }).
 * Qualquer outra coisa → genérica. O conteúdo do erro nunca é repassado.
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
