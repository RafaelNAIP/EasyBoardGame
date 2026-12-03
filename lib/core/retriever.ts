import type { ContextChunk, GameId } from "./types";

/**
 * The single context-retrieval contract.
 * The route only knows THIS interface: switching full-text for RAG means swapping the
 * injected implementation, without touching the route, the prompt or the UI.
 */
export interface Retriever {
  /**
   * Returns the excerpts of `gameId`'s manual relevant to `question`.
   * Implementations may ignore `question` (FullTextRetriever).
   * @throws GameNotFoundError if the game doesn't exist.
   */
  getContext(question: string, gameId: GameId): Promise<ContextChunk[]>;
}
