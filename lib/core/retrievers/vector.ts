import type { Retriever } from "../retriever";
import type { ContextChunk, GameId } from "../types";
import type { ChunkIndex, Embedder } from "../ports";
import { ManualInvalidError } from "../errors";

/** Phase R (RAG). Ports come in through the constructor, keeping this file free of SDKs and SQL. */
export interface VectorRetrieverDeps {
  embedder: Embedder;
  index: ChunkIndex;
  /** How many search chunks per question (the pinned ones don't count). */
  topK: number;
}

/**
 * The question becomes an embedding; the index returns the closest chunks (hybrid search).
 * The pinned chunks (symbol glossary) always come first, so [markers] in any chunk make sense.
 */
export class VectorRetriever implements Retriever {
  readonly stablePerGame = false;

  constructor(private readonly deps: VectorRetrieverDeps) {}

  async getContext(question: string, gameId: GameId): Promise<ContextChunk[]> {
    const text = question.trim();
    const [pinned, hits] = await Promise.all([
      this.deps.index.pinned(gameId),
      text ? this.search(text, gameId) : Promise.resolve([]),
    ]);
    if (pinned.length === 0 && hits.length === 0 && text) {
      throw new ManualInvalidError(gameId, "jogo sem trechos indexados (rodar a ingestão)");
    }
    const pinnedIds = new Set(pinned.map((c) => c.id));
    return [...pinned, ...hits.filter((c) => !pinnedIds.has(c.id))];
  }

  private async search(text: string, gameId: GameId): Promise<ContextChunk[]> {
    const [embedding] = await this.deps.embedder.embed([text]);
    return this.deps.index.search(gameId, { text, embedding: embedding! }, this.deps.topK);
  }
}
