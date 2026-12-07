import "server-only";
import { loadConfig } from "../config";
import { getEnv, serverApiKey } from "../env";
import { FsManualStore } from "../infra/fs-manual-store";
import { FullTextRetriever } from "../core/retrievers/full-text";
import { VectorRetriever } from "../core/retrievers/vector";
import { PgChunkIndex } from "../infra/pg-chunk-index";
import { neonSql } from "../infra/db/neon";
import { aiSdkEmbedder } from "../llm/embeddings";
import { getEmbeddingModel } from "../llm/provider";
import type { Retriever } from "../core/retriever";
import type { ManualStore } from "../core/ports";
import type { Config } from "../core/types";

/**
 * Composition root: the ONLY place that picks concrete implementations.
 * The route and the pages ask for dependencies here and only know interfaces.
 */
export interface Container {
  config: Config;
  store: ManualStore;
  retriever: Retriever;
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
  const retriever: Retriever =
    config.retriever.kind === "vector"
      ? new VectorRetriever({
          embedder: aiSdkEmbedder(getEmbeddingModel(env.EMBEDDINGS_API_KEY!)),
          index: new PgChunkIndex(neonSql(env.DATABASE_URL!)),
          topK: config.retriever.topK ?? 8,
        })
      : new FullTextRetriever(store);

  container = { config, store, retriever, serverApiKey: serverApiKey(env) };
  return container;
}
