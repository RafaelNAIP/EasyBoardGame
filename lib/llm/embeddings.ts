import { embedMany, type EmbeddingModel } from "ai";
import type { Embedder } from "../core/ports";

/**
 * Embedding model decided for Phase R (2026-12-07): cheap and multilingual. It only finds the
 * chunks; any answering model (Claude, Gemini, GPT) reads them as text. The Python ingestion
 * must use the same model and size, or the vectors won't be comparable.
 */
export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;

/** Embedder over any AI SDK embedding model (the OpenAI one comes from lib/llm/provider.ts). */
export function aiSdkEmbedder(model: EmbeddingModel<string>): Embedder {
  return {
    async embed(texts) {
      if (texts.length === 0) return [];
      const { embeddings } = await embedMany({ model, values: texts });
      for (const v of embeddings) {
        if (v.length !== EMBEDDING_DIMENSIONS) {
          throw new Error(`embedding com ${v.length} dimensões; o índice espera ${EMBEDDING_DIMENSIONS}`);
        }
      }
      return embeddings;
    },
  };
}
