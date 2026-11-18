import type { ContextChunk, GameMeta } from "./types";

export const NO_CHUNKS_NOTICE = "(nenhum trecho relevante encontrado)";

/**
 * Serializa os chunks recuperados no bloco de MANUAL que vai para o modelo.
 * Formato (estável, byte a byte, para o cache funcionar):
 *
 *   <manual jogo="Nome" versao="2ª ed." idioma="pt-BR">
 *   <trecho origem="Manual completo">
 *   ...texto...
 *   </trecho>
 *   </manual>
 *
 * Funciona igual para 1 chunk (full-text) ou N chunks (RAG). Só nome, versão,
 * idioma, origem e texto entram: nada volátil (score, ids, datas).
 * Atributos são escapados; o texto do manual vai intacto.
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

/** Extrai o texto da última mensagem do usuário (insumo do Retriever). */
export function lastUserQuestion(messages: { role: string; content: string }[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m?.role === "user") return m.content;
  }
  return "";
}
