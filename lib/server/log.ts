/** Replaces the key with "[chave]" in any text that goes to the log. */
export function redact(text: string, key: string): string {
  return text.split(key).join("[chave]");
}

/** Version of the error that may go to the log: only name, status and message, without the key. */
export function loggableError(error: unknown, key: string): string {
  if (error instanceof Error) {
    const status = (error as { statusCode?: unknown }).statusCode;
    const parts = [error.name, status === undefined ? "" : `status ${String(status)}`, error.message];
    return redact(parts.filter(Boolean).join(" · "), key);
  }
  return redact(String(error), key);
}
