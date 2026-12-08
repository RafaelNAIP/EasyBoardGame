import "server-only";
import { loadConfig } from "../config";
import { getEnv, serverApiKey } from "../env";
import { FsManualStore } from "../infra/fs-manual-store";
import { FullTextRetriever } from "../core/retrievers/full-text";
import { VectorRetriever } from "../core/retrievers/vector";
import { PgChunkIndex } from "../infra/pg-chunk-index";
import { PgRateLimiter } from "../infra/pg-rate-limiter";
import { neonSql } from "../infra/db/neon";
import { EMBEDDING_QUESTIONS_PER_HOUR } from "../core/limits";
import { aiSdkEmbedder } from "../llm/embeddings";
import { getEmbeddingModel } from "../llm/provider";
import { posthogSettings } from "../analytics/posthog";
import { posthogRetrievalFlag, type RetrievalOptions } from "./retrieval-mode";
import type { ManualStore } from "../core/ports";
import type { Config } from "../core/types";

/**
 * Composition root: the ONLY place that picks concrete implementations.
 * The route and the pages ask for dependencies here and only know interfaces.
 */
export interface Container {
  config: Config;
  store: ManualStore;
  /** The retrievers and how each request picks one (retrieval_mode flag, Phase R). */
  retrieval: RetrievalOptions;
  /** Only with ALLOW_SERVER_KEY=true (local mode). Undefined on deploy. */
  serverApiKey?: string;
}

let container: Container | undefined;

export function getContainer(): Container {
  if (container) return container;

  const config = loadConfig();
  const store = new FsManualStore(config.retriever.manualsDir);
  const env = getEnv();
  const retrieval: RetrievalOptions = { full: new FullTextRetriever(store), secret: "" };

  // parseEnv already guarantees DATABASE_URL and EMBEDDINGS_API_KEY when RETRIEVER=vector.
  if (config.retriever.kind === "vector") {
    const sql = neonSql(env.DATABASE_URL!);
    // The embeddings key doubles as the HMAC secret: neither the rate-limit table nor PostHog
    // ever gets a reversible IP.
    const secret = env.EMBEDDINGS_API_KEY!;
    retrieval.secret = secret;
    retrieval.rag = {
      retriever: new VectorRetriever({
        embedder: aiSdkEmbedder(getEmbeddingModel(secret)),
        index: new PgChunkIndex(sql),
        topK: config.retriever.topK ?? 8,
      }),
      limiter: new PgRateLimiter(sql, { limit: EMBEDDING_QUESTIONS_PER_HOUR, windowSeconds: 3600, secret }),
    };
    retrieval.forced = env.RETRIEVAL_MODE;
    const posthog = posthogSettings({
      NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
      NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    });
    if (posthog) {
      retrieval.flag = posthogRetrievalFlag({ host: String(posthog.config.api_host), key: posthog.key });
    }
  }

  container = { config, store, retrieval, serverApiKey: serverApiKey(env) };
  return container;
}
