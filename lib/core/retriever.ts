import type { ContextChunk, GameId } from "./types";

/**
 * The single context-retrieval contract.
 * The route only knows THIS interface: switching full-text for RAG means swapping the
 * injected implementation, without touching the route, the prompt or the UI.
 */
export interface Retriever {
  /**
   * false = the chunks depend on the question (RAG), so the manual block can't be the cached
   * prefix. Absent or true = same chunks for every question of a game (FullTextRetriever).
   */
  readonly stablePerGame?: boolean;

  /**
   * Returns the excerpts of `gameId`'s manual relevant to `question`.
   * Implementations may ignore `question` (FullTextRetriever).
   * @throws GameNotFoundError if the game doesn't exist.
   */
  getContext(question: string, gameId: GameId): Promise<ContextChunk[]>;
}
