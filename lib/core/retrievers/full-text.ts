import type { Retriever } from "../retriever";
import type { ContextChunk, GameId } from "../types";
import type { ManualStore } from "../ports";
import { MANUAL_FILES } from "../ports";
import { GameNotFoundError, ManualInvalidError } from "../errors";

/**
 * Full-context mode (the default; RAG is the alternative, see VectorRetriever). Returns the WHOLE manual (manuais/<gameId>/clean.md)
 * as a single ContextChunk, ignoring the question.
 *
 * Why it's good enough: board game manuals fit comfortably in the
 * context window, and with prompt caching the cost of the following questions
 * drops to the cache-read price.
 */
export class FullTextRetriever implements Retriever {
  constructor(private readonly store: ManualStore) {}

  async getContext(_question: string, gameId: GameId): Promise<ContextChunk[]> {
    if (!(await this.store.exists(gameId, MANUAL_FILES.clean))) {
      throw new GameNotFoundError(gameId);
    }
    // Text returned untouched: any byte that differs between requests breaks the prompt cache.
    const text = await this.store.readFile(gameId, MANUAL_FILES.clean);
    if (text.trim() === "") {
      throw new ManualInvalidError(gameId, `${MANUAL_FILES.clean} vazio`);
    }
    return [{ id: `${gameId}#full`, gameId, text, source: "Manual completo" }];
  }
}
