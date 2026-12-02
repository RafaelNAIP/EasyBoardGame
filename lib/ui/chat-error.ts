import { FRIENDLY_ERRORS } from "../llm/friendly-errors";

const KNOWN = new Set<string>(Object.values(FRIENDLY_ERRORS));

/**
 * Mensagem que a tela mostra para um erro do useChat.
 * - Erro no meio do stream: o servidor já mandou uma das FRIENDLY_ERRORS (F4) → passa intacta.
 * - Erro HTTP: o transporte põe o corpo JSON cru no `message`. Se o campo `error` for uma das
 *   FRIENDLY_ERRORS (o 401 de chave da F10), mostra ela; senão (400/404/500) → genérica.
 * - Rede ou qualquer outra coisa → genérica.
 */
export function chatErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message.trim() : "";
  if (KNOWN.has(msg)) return msg;
  const fromJson = jsonErrorField(msg);
  return fromJson !== undefined && KNOWN.has(fromJson) ? fromJson : FRIENDLY_ERRORS.generic;
}

function jsonErrorField(raw: string): string | undefined {
  try {
    const body: unknown = JSON.parse(raw);
    if (typeof body === "object" && body !== null && "error" in body && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // não é JSON
  }
  return undefined;
}
