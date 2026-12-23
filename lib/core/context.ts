import type { ContextChunk, GameMeta } from "./types";
import { isTeachingRequest } from "./answer-mode";
import { formatOtherNamesBlock, type OtherName } from "./other-names";

const NO_CHUNKS_NOTICE = "(nenhum trecho relevante encontrado)";

/**
 * Sent right after the manual block only when it holds selected parts of the manual (RAG). The
 * rag mode used to tell people about "os trechos que tenho"; this sits next to the parts, outside
 * the shared system prompt, so the full-manual mode and its cache are untouched. Fixed text, without
 * the words it wants to avoid (the bot repeated them).
 */
export const PARTIAL_MANUAL_NOTE =
  "Para a pessoa, as seções acima são o manual. Responda como quem conhece o livro e nunca comente o que " +
  "você recebeu, leu ou tem à disposição, nem limite a resposta a isso. Vale também na explicação que vem " +
  'depois da frase de "não encontrado": diga apenas "o manual não traz isso" ou aponte a seção mais próxima.';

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
 * `partial` (RAG) names the tag <secao>, so the bot doesn't read "trecho" around every part.
 */
export function formatManualBlock(
  game: GameMeta,
  chunks: ContextChunk[],
  otherNames?: readonly OtherName[],
  partial = false,
): string {
  const tag = partial ? "secao" : "trecho";
  const open =
    `<manual jogo="${escapeAttr(game.name)}" versao="${escapeAttr(game.manualVersion)}"` +
    ` idioma="${escapeAttr(game.language)}">`;
  const body =
    chunks.length === 0
      ? NO_CHUNKS_NOTICE
      : chunks
          .map((c) => `<${tag} origem="${escapeAttr(c.source)}">\n${c.text}\n</${tag}>`)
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

/**
 * What the RAG search compares in a conversation: the current question, then the one before it, because
 * "e se ele estiver ferido?" alone doesn't say who "ele" is. Only the user's words, and only one step
 * back: older turns would pull the search away. A lesson from scratch before it names no topic.
 */
export function conversationSearchText(messages: { role: string; content: string }[]): string {
  const [question = "", previous = ""] = messages.filter((m) => m.role === "user").reverse().map((m) => m.content);
  const useful = previous.trim() !== "" && previous !== question && !isTeachingRequest(previous);
  return useful ? `${question}\n${previous}` : question;
}

/** Extracts the text of the user's last message (input for the Retriever). */
export function lastUserQuestion(messages: { role: string; content: string }[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "user") return m.content;
  }
  return "";
}
