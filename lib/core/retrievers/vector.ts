import type { Retriever } from "../retriever";
import type { ContextChunk, GameId } from "../types";
import { NotImplementedError } from "../errors";

/**
 * v2 (RAG): STUB. Not to be implemented in the MVP.
 *
 * Ports RAG will need (define them when the time comes):
 *   - Embedder:    embed(texts: string[]): Promise<number[][]>
 *   - VectorIndex: query(gameId, vector, topK): Promise<ContextChunk[]>
 * Both come in through the constructor, keeping this file free of SDKs.
 */
export interface VectorRetrieverDeps {
  // TODO: embedder: Embedder;
  // TODO: index: VectorIndex;
  topK: number;
}

export class VectorRetriever implements Retriever {
  constructor(private readonly deps: VectorRetrieverDeps) {}

  async getContext(question: string, gameId: GameId): Promise<ContextChunk[]> {
    // TODO: offline indexing (script scripts/index-manuals.ts):
    //       - split clean.md by Markdown heading (## / ###), keeping
    //         the section label in ContextChunk.source for citations;
    //       - chunks of ~500–1000 tokens with a small overlap;
    //       - generate embeddings and write them to the index, partitioned by gameId.
    // TODO: at runtime:
    //       - embed(question) → query(gameId, vector, deps.topK);
    //       - sort by score desc and return;
    //       - if no chunk passes a minimum score, return []: the prompt
    //         already tells the model to answer "Não encontrei isso no manual".
    // TODO: consider rewriting the question using the history (follow-up
    //       questions like "e se for no meu turno?").
    void this.deps;
    void question;
    throw new NotImplementedError(`VectorRetriever.getContext(${gameId})`);
  }
}
