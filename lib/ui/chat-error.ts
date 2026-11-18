import { FRIENDLY_ERRORS } from "../llm/friendly-errors";

const KNOWN = new Set<string>(Object.values(FRIENDLY_ERRORS));

/**
 * Mensagem que a tela mostra para um erro do useChat.
 * - Erro no meio do stream: o servidor já mandou uma das FRIENDLY_ERRORS (F4) → passa intacta.
 * - Erro HTTP (400/404/500): o transporte põe o corpo JSON cru no `message` → genérica.
 * - Rede ou qualquer outra coisa → genérica.
 */
export function chatErrorMessage(error: unknown): string {
  const msg = error instanceof Error ? error.message.trim() : "";
  return KNOWN.has(msg) ? msg : FRIENDLY_ERRORS.generic;
}
