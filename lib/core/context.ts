import type { ContextChunk, GameMeta } from "./types";

export const NO_CHUNKS_NOTICE = "(nenhum trecho relevante encontrado)";

/**
 * Serializes the retrieved chunks into the MANUAL block sent to the model.
 * Format (stable, byte for byte, so the cache works):
 *
 *   <manual jogo="Nome" versao="2ª ed." idioma="pt-BR">
 *   <trecho origem="Manual completo">
 *   ...texto...
 *   </trecho>
 *   </manual>
 *
 * Works the same for 1 chunk (full-text) or N chunks (RAG). Only name, version,
 * language, source and text go in: nothing volatile (score, ids, dates).
 * Attributes are escaped; the manual text goes in untouched.
 */
export function formatManualBlock(game: GameMeta, chunks: ContextChunk[]): string {
  const open =
    `<manual jogo="${escapeAttr(game.name)}" versao="${escapeAttr(game.manualVersion)}"` +
    ` idioma="${escapeAttr(game.language)}">`;
  const body =
    chunks.length === 0
      ? NO_CHUNKS_NOTICE
      : chunks
          .map((c) => `<trecho origem="${escapeAttr(c.source)}">\n${c.text}\n</trecho>`)
          .join("\n");
  return `${open}\n${body}\n</manual>`;
}

function escapeAttr(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

/** Extracts the text of the user's last message (input for the Retriever). */
export function lastUserQuestion(messages: { role: string; content: string }[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "user") return m.content;
  }
  return "";
}
