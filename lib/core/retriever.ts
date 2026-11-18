import type { ContextChunk, GameId } from "./types";

/**
 * Contrato único de recuperação de contexto.
 * A rota só conhece ESTA interface — trocar full-text por RAG é trocar a
 * implementação injetada, sem mexer na rota, no prompt ou na UI.
 */
export interface Retriever {
  /**
   * Devolve os trechos do manual de `gameId` relevantes para `question`.
   * Implementações podem ignorar `question` (FullTextRetriever).
   * @throws GameNotFoundError se o jogo não existir.
   */
  getContext(question: string, gameId: GameId): Promise<ContextChunk[]>;
}
