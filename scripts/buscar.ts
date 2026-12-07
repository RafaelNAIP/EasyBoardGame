// Debug the RAG search against the real database (npm run buscar -- <game> "<question>").
// Shows what the VectorRetriever would send to the model: pinned chunks + top hits with score.
// Costs one embedding call (~US$ 0.000001). Never prints keys or URLs.
import nextEnv from "@next/env";
import { createOpenAI } from "@ai-sdk/openai";
import { EMBEDDING_MODEL, aiSdkEmbedder } from "../lib/llm/embeddings";
import { PgChunkIndex } from "../lib/infra/pg-chunk-index";
import { neonSql } from "../lib/infra/db/neon";
import { VectorRetriever } from "../lib/core/retrievers/vector";

// @next/env is CommonJS: under tsx's ESM loader only the default export exists.
nextEnv.loadEnvConfig(process.cwd());

async function main() {
  const [gameId, question, topK = "4"] = process.argv.slice(2);
  const key = process.env.EMBEDDINGS_API_KEY;
  const url = process.env.DATABASE_URL;
  if (!gameId || !question) throw new Error('Uso: npm run buscar -- <jogo> "<pergunta>" [topK]');
  if (!key || !url) throw new Error("Defina EMBEDDINGS_API_KEY e DATABASE_URL no .env.local");

  const retriever = new VectorRetriever({
    embedder: aiSdkEmbedder(createOpenAI({ apiKey: key }).textEmbeddingModel(EMBEDDING_MODEL)),
    index: new PgChunkIndex(neonSql(url)),
    topK: Number(topK),
  });
  const started = Date.now();
  const chunks = await retriever.getContext(question, gameId);
  console.log(`${chunks.length} trechos em ${Date.now() - started} ms`);
  for (const c of chunks) {
    const score = c.score === undefined ? "fixo " : c.score.toFixed(3);
    console.log(`  ${score}  ${c.source}  (${c.text.length} caracteres)`);
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
