import "server-only";
import { loadConfig } from "../config";
import { freeTierConfigOf, getEnv, serverApiKey, type Env } from "../env";
import { PgUsageStore } from "../infra/pg-usage-store";
import { PgInviteStore } from "../infra/pg-invite-store";
import { freeKeys } from "./free-person";
import { FsManualStore } from "../infra/fs-manual-store";
import { FullTextRetriever } from "../core/retrievers/full-text";
import { VectorRetriever } from "../core/retrievers/vector";
import { ragGameRule } from "../core/rag-games";
import { PgChunkIndex } from "../infra/pg-chunk-index";
import { PgRateLimiter } from "../infra/pg-rate-limiter";
import { MemoryRateLimiter } from "../infra/memory-rate-limiter";
import { neonSql } from "../infra/db/neon";
import { PgFavoritesStore } from "../infra/pg-favorites-store";
import { listGames } from "../core/catalog";
import { authConfigOf } from "../env";
import { getAuth, sessionUserId } from "./auth";
import type { FavoritesDeps } from "./favorites-handler";
import type { InitialSessionDeps } from "./initial-session";
import { DEFAULT_TOP_K, EMBEDDING_QUESTIONS_PER_HOUR } from "../core/limits";
import { aiSdkEmbedder } from "../llm/embeddings";
import { getEmbeddingModel } from "../llm/embedding-provider";
import { getLanguageModel } from "../llm/provider";
import { fakeLanguageModel } from "../llm/fake-model";
import { posthogSettings } from "../analytics/posthog";
import { retrievalModeOf, type RetrievalOptions } from "./retrieval-mode";
import { answerStyleOf, type AnswerStyleOptions } from "./answer-style";
import { anonymousVisitorId, posthogFlags, type FlagMap } from "./flags";
import { posthogCapture, visitorTraces, type GenerationRecord } from "./llm-telemetry";
import { randomBytes } from "node:crypto";
import type { InviteStore, ManualStore, RateLimiter, UsageStore } from "../core/ports";
import type { Config } from "../core/types";
import type { LanguageModel } from "ai";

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
  /**
   * The anonymous id the flags and the traces see (experiment 001 assigns variants by it). The route
   * computes it ONCE per request and passes the same value to every flag and to the traces.
   */
  visitorId: (ip: string | null, sessionId: string | null) => string;
  /** Phase O: the trace recorder for one visitor id. Absent without PostHog settings. */
  traces?: (visitorId: string) => (record: GenerationRecord) => Promise<void>;
  /**
   * Creates the model with the request's key and model (F10). The real provider, or the fake model of
   * the E2E with E2E_FAKE_LLM=1 (parseEnv refuses it on a Vercel deploy).
   */
  modelFor: (apiKey: string, model: string) => LanguageModel;
  /** Per-IP question limit of the E2E (E2E_QUESTION_LIMIT, Phase 12). Undefined otherwise. */
  questionLimiter?: RateLimiter;
  /** Only with ALLOW_SERVER_KEY=true (local mode). Undefined on deploy. */
  serverApiKey?: string;
  /**
   * The free test (Phase G2). Undefined = off: the site works exactly as before. On only with
   * FREE_API_KEY, FREE_TIER_SECRET and DATABASE_URL, and FREE_TIER not "off" (parseEnv checks them).
   */
  free?: {
    /** The key of the Anthropic workspace made for the free test. */
    apiKey: string;
    /** Signs the person's cookie (derived from FREE_TIER_SECRET; never the counters' key). */
    cookieKey: string;
    usage: UsageStore;
    /** Invites of shops and communities (Phase G4), checked in the database on every request. */
    invites: InviteStore;
    /** Signs the invite cookie (derived from FREE_TIER_SECRET; never the person's or the counters' key). */
    inviteKey: string;
  };
}

let store: ManualStore | undefined;

/**
 * Only the manual store, for the pages: they need no database, PostHog or retrievers, so they don't
 * build the whole container. The container reuses this same store.
 */
export function getStore(): ManualStore {
  store ??= new FsManualStore(loadConfig().retriever.manualsDir);
  return store;
}

let favorites: { deps: FavoritesDeps | null } | undefined;

/** /api/favoritos dependencies (Phase C4), or null when the login is off. */
export function getFavoritesDeps(): FavoritesDeps | null {
  if (!favorites) {
    const cfg = authConfigOf(getEnv());
    const auth = getAuth();
    favorites = {
      deps:
        cfg && auth
          ? {
              userId: sessionUserId(auth),
              store: new PgFavoritesStore(neonSql(cfg.databaseUrl)),
              catalog: async () => new Set((await listGames(getStore())).map((g) => g.id)),
              siteOrigin: cfg.baseURL,
              now: () => new Date(),
            }
          : null,
    };
  }
  return favorites.deps;
}

/** Session and favorites read on the server for the catalog page. null = login off. */
export function getInitialSessionDeps(): InitialSessionDeps | null {
  const auth = getAuth();
  const deps = getFavoritesDeps();
  return auth && deps ? { session: (headers) => auth.api.getSession({ headers }), store: deps.store } : null;
}

let container: Container | undefined;

export function getContainer(): Container {
  container ??= buildContainer(getEnv(), getStore());
  return container;
}

/** Builds the container from a validated environment (exported for the tests; production uses getContainer). */
export function buildContainer(env: Env, manualStore?: ManualStore): Container {
  const config = loadConfig(env);
  const store = manualStore ?? new FsManualStore(config.retriever.manualsDir);
  // The ONE secret of the anonymous visitor id (flags and traces). It must stay the embeddings key:
  // changing it changes every visitor's id and mixes the variants of a running experiment. Without
  // that key, a per-process random one: the session id is random already; only the IP fallback
  // changes id between instances.
  const visitorSecret = env.EMBEDDINGS_API_KEY ?? randomBytes(32).toString("hex");
  const visitorId = (ip: string | null, sessionId: string | null) => anonymousVisitorId(ip, sessionId, visitorSecret);

  // One PostHog call per visitor reads every flag (retrieval_mode, answer_style).
  const posthog = posthogSettings(env);
  const host = String(posthog?.config.api_host);
  const flags = posthog ? posthogFlags({ host, key: posthog.key }) : undefined;
  // Phase O: one $ai_generation per answer, under the same anonymous id as the flags.
  const traces = posthog ? visitorTraces(posthogCapture({ host, key: posthog.key })) : undefined;
  const answerStyle: AnswerStyleOptions = {
    forced: env.ANSWER_STYLE,
    ...(flags ? { flag: async (id: string) => answerStyleOf(await flags(id)) } : {}),
  };

  const freeTier = freeTierConfigOf(env);
  const keys = freeTier ? freeKeys(freeTier.secret) : undefined;

  return {
    config,
    store,
    retrieval: retrievalOptions(env, config, store, flags),
    answerStyle,
    visitorId,
    traces,
    modelFor: env.E2E_FAKE_LLM
      ? (_apiKey, model) => fakeLanguageModel(model)
      : (apiKey, model) => getLanguageModel(config.llm, apiKey, model),
    serverApiKey: serverApiKey(env),
    ...(freeTier && keys
      ? {
          free: {
            apiKey: freeTier.apiKey,
            cookieKey: keys.cookie,
            // The counters keep only keyed hashes of the person and the IP, under their own key.
            usage: new PgUsageStore(neonSql(freeTier.databaseUrl), { secret: keys.counters }),
            invites: new PgInviteStore(neonSql(freeTier.databaseUrl)),
            inviteKey: keys.invite,
          },
        }
      : {}),
    questionLimiter:
      env.E2E_QUESTION_LIMIT === undefined
        ? undefined
        : new MemoryRateLimiter({ limit: env.E2E_QUESTION_LIMIT, windowSeconds: 3600 }),
  };
}

/** The whole manual always; RAG, its limit and the retrieval_mode flag only with RETRIEVER=vector. */
function retrievalOptions(
  env: Env,
  config: Config,
  store: ManualStore,
  flags: ((id: string) => Promise<FlagMap>) | undefined,
): RetrievalOptions {
  const full = new FullTextRetriever(store);
  if (config.retriever.kind !== "vector") return { full };
  // parseEnv already guarantees DATABASE_URL and EMBEDDINGS_API_KEY when RETRIEVER=vector.
  const sql = neonSql(env.DATABASE_URL!);
  // The rate-limit table keeps an HMAC of the IP under the embeddings key: never a reversible IP.
  const secret = env.EMBEDDINGS_API_KEY!;
  return {
    full,
    rag: {
      retriever: new VectorRetriever({
        embedder: aiSdkEmbedder(getEmbeddingModel(secret)),
        index: new PgChunkIndex(sql),
        topK: config.retriever.topK ?? DEFAULT_TOP_K,
      }),
      // E2E_QUESTION_LIMIT (refused on Vercel) also serves the local evals: a full round has more questions
      // than the hourly limit, and an in-memory counter writes nothing to the production database.
      limiter:
        env.E2E_QUESTION_LIMIT === undefined
          ? new PgRateLimiter(sql, { limit: EMBEDDING_QUESTIONS_PER_HOUR, windowSeconds: 3600, secret })
          : new MemoryRateLimiter({ limit: env.E2E_QUESTION_LIMIT, windowSeconds: 3600 }),
    },
    ragAllowed: ragGameRule(store),
    forced: env.RETRIEVAL_MODE,
    ...(flags ? { flag: async (id: string) => retrievalModeOf(await flags(id)) } : {}),
  };
}
