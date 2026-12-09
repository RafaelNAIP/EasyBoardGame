import { createOpenAI } from "@ai-sdk/openai";
import type { EmbeddingModel } from "ai";
import { EMBEDDING_MODEL } from "./embeddings";

/**
 * EMBEDDING PROVIDER: the one documented exception to "provider SDK only in lib/llm/provider.ts".
 * It has NO `server-only` import on purpose: scripts (`npm run buscar`, run by tsx outside Next,
 * without the `react-server` condition) need the very same model the server uses.
 * The server's embedding model (Phase R): OpenAI, paid by the server key EMBEDDINGS_API_KEY.
 */
export function getEmbeddingModel(apiKey: string): EmbeddingModel<string> {
  return createOpenAI({ apiKey }).textEmbeddingModel(EMBEDDING_MODEL);
}
