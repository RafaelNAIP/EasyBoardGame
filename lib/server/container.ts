import "server-only";
import { loadConfig } from "../config";
import { getEnv, serverApiKey } from "../env";
import { FsManualStore } from "../infra/fs-manual-store";
import { FullTextRetriever } from "../core/retrievers/full-text";
import { VectorRetriever } from "../core/retrievers/vector";
import { PgChunkIndex } from "../infra/pg-chunk-index";
import { PgRateLimiter } from "../infra/pg-rate-limiter";
import { EMBEDDING_QUESTIONS_PER_HOUR } from "../core/limits";
import { neonSql } from "../infra/db/neon";
import { aiSdkEmbedder } from "../llm/embeddings";
import { getEmbeddingModel } from "../llm/provider";
import type { Retriever } from "../core/retriever";
import type { ManualStore, RateLimiter } from "../core/ports";
import type { Config } from "../core/types";

/**
 * Composition root: the ONLY place that picks concrete implementations.
 * The route and the pages ask for dependencies here and only know interfaces.
 */
export interface Container {
  config: Config;
  store: ManualStore;
  retriever: Retriever;
  /** Per-IP question limit, only when the server pays for embeddings (RETRIEVER=vector). */
  embeddingLimiter?: RateLimiter;
  /** Only with ALLOW_SERVER_KEY=true (local mode). Undefined on deploy. */
  serverApiKey?: string;
}

let container: Container | undefined;

export function getContainer(): Container {
  if (container) return container;

  const config = loadConfig();
  const store = new FsManualStore(config.retriever.manualsDir);
  const env = getEnv();
  // parseEnv already guarantees DATABASE_URL and EMBEDDINGS_API_KEY when RETRIEVER=vector.
  let retriever: Retriever = new FullTextRetriever(store);
  let embeddingLimiter: RateLimiter | undefined;
  if (config.retriever.kind === "vector") {
    const sql = neonSql(env.DATABASE_URL!);
    retriever = new VectorRetriever({
      embedder: aiSdkEmbedder(getEmbeddingModel(env.EMBEDDINGS_API_KEY!)),
      index: new PgChunkIndex(sql),
      topK: config.retriever.topK ?? 8,
    });
    // The embeddings key doubles as the HMAC secret: the table never holds a reversible IP.
    embeddingLimiter = new PgRateLimiter(sql, {
      limit: EMBEDDING_QUESTIONS_PER_HOUR,
      windowSeconds: 3600,
      secret: env.EMBEDDINGS_API_KEY!,
    });
  }

  container = { config, store, retriever, embeddingLimiter, serverApiKey: serverApiKey(env) };
  return container;
}
