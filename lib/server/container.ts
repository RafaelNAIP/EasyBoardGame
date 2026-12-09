import "server-only";
import { loadConfig } from "../config";
import { getEnv, serverApiKey } from "../env";
import { FsManualStore } from "../infra/fs-manual-store";
import { FullTextRetriever } from "../core/retrievers/full-text";
import { VectorRetriever } from "../core/retrievers/vector";
import { PgChunkIndex } from "../infra/pg-chunk-index";
import { PgRateLimiter } from "../infra/pg-rate-limiter";
import { neonSql } from "../infra/db/neon";
import { DEFAULT_TOP_K, EMBEDDING_QUESTIONS_PER_HOUR } from "../core/limits";
import { aiSdkEmbedder } from "../llm/embeddings";
import { getEmbeddingModel } from "../llm/provider";
import { posthogSettings } from "../analytics/posthog";
import { retrievalModeOf, type RetrievalOptions } from "./retrieval-mode";
import { answerStyleOf, type AnswerStyleOptions } from "./answer-style";
import { posthogFlags } from "./flags";
import { posthogCapture, visitorTraces, type GenerationRecord } from "./llm-telemetry";
import { randomBytes } from "node:crypto";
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
  /** How each conversation gets its answer style (answer_style flag, Phase X). */
  answerStyle: AnswerStyleOptions;
  /** Phase O: the trace recorder for one visitor. Absent without PostHog settings. */
  traces?: (ip: string | null, sessionId: string | null) => (record: GenerationRecord) => Promise<void>;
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
  // One PostHog call per visitor reads every flag (retrieval_mode, answer_style).
  const posthog = posthogSettings({
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  });
  const flags = posthog ? posthogFlags({ host: String(posthog.config.api_host), key: posthog.key }) : undefined;
  // HMAC secret of the anonymous flag id. Without the embeddings key, a per-process random one: the
  // session id is random already; only the IP fallback changes id between instances.
  const flagSecret = env.EMBEDDINGS_API_KEY ?? randomBytes(32).toString("hex");
  // Phase O: one $ai_generation per answer, under the same anonymous id as the flags.
  const traces = posthog
    ? visitorTraces(posthogCapture({ host: String(posthog.config.api_host), key: posthog.key }), flagSecret)
    : undefined;
  const answerStyle: AnswerStyleOptions = {
    forced: env.ANSWER_STYLE,
    secret: flagSecret,
    ...(flags ? { flag: async (id: string) => answerStyleOf(await flags(id)) } : {}),
  };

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
        topK: config.retriever.topK ?? DEFAULT_TOP_K,
      }),
      limiter: new PgRateLimiter(sql, { limit: EMBEDDING_QUESTIONS_PER_HOUR, windowSeconds: 3600, secret }),
    };
    retrieval.forced = env.RETRIEVAL_MODE;
    if (flags) retrieval.flag = async (id) => retrievalModeOf(await flags(id));
  }

  container = { config, store, retrieval, answerStyle, traces, serverApiKey: serverApiKey(env) };
  return container;
}
