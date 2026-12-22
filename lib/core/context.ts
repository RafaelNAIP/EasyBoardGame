import type { ContextChunk, GameMeta } from "./types";
import { formatOtherNamesBlock, type OtherName } from "./other-names";

const NO_CHUNKS_NOTICE = "(nenhum trecho relevante encontrado)";

/**
 * Sent right after the manual block only when it holds selected parts of the manual (RAG). The
 * rag mode used to tell people about "os trechos que tenho"; this sits next to the parts, outside
 * the shared system prompt, so the full-manual mode and its cache are untouched. Fixed text.
 */
export const PARTIAL_MANUAL_NOTE =
  "As partes do manual acima foram escolhidas para esta pergunta. Responda como quem conhece o " +
  "manual: nunca diga à pessoa que recebeu trechos, partes, um contexto ou resultados de uma busca. " +
  'Isso vale também na explicação que vem depois da frase de "não encontrado": fale do manual ' +
  '("o manual não traz…"), nunca do que você recebeu.';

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
export function formatManualBlock(game: GameMeta, chunks: ContextChunk[], otherNames?: readonly OtherName[]): string {
  const open =
    `<manual jogo="${escapeAttr(game.name)}" versao="${escapeAttr(game.manualVersion)}"` +
    ` idioma="${escapeAttr(game.language)}">`;
  const body =
    chunks.length === 0
      ? NO_CHUNKS_NOTICE
      : chunks
          .map((c) => `<trecho origem="${escapeAttr(c.source)}">\n${c.text}\n</trecho>`)
          .join("\n");
  const names = otherNames?.length ? `\n${formatOtherNamesBlock(otherNames)}` : "";
  return `${open}\n${body}${names}\n</manual>`;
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
