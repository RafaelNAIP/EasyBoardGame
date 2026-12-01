import "server-only";
import { loadConfig } from "../config";
import { getEnv, serverApiKey } from "../env";
import { FsManualStore } from "../infra/fs-manual-store";
import { FullTextRetriever } from "../core/retrievers/full-text";
import { VectorRetriever } from "../core/retrievers/vector";
import type { Retriever } from "../core/retriever";
import type { ManualStore } from "../core/ports";
import type { Config } from "../core/types";

/**
 * Composition root: o ÚNICO lugar que escolhe implementações concretas.
 * A rota e as páginas pedem dependências daqui e só conhecem interfaces.
 */
export interface Container {
  config: Config;
  store: ManualStore;
  retriever: Retriever;
  /** Só com ALLOW_SERVER_KEY=true (modo local). No deploy fica undefined. */
  serverApiKey?: string;
}

let container: Container | undefined;

export function getContainer(): Container {
  if (container) return container;

  const config = loadConfig();
  const store = new FsManualStore(config.retriever.manualsDir);
  const retriever: Retriever =
    config.retriever.kind === "vector"
      ? new VectorRetriever({ topK: config.retriever.topK ?? 8 }) // TODO v2: injetar embedder + índice
      : new FullTextRetriever(store);

  container = { config, store, retriever, serverApiKey: serverApiKey(getEnv()) };
  return container;
}
