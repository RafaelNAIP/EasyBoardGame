import type { RateLimiter } from "../core/ports";
import type { Retriever } from "../core/retriever";
import { isTeachingRequest } from "../core/answer-mode";
import type { FlagMap } from "./flags";

import type { RetrievalMode } from "../core/types";

// The type lives in lib/core/types.ts; re-exported here for the callers of this module.
export type { RetrievalMode };

/** The PostHog feature flag that picks the mode per visitor (Phase R; experiment in Phase X). */
const RETRIEVAL_FLAG = "retrieval_mode";

/** retrieval_mode from a visitor's flags: rag only when the flag is on with the rag variant. */
export function retrievalModeOf(flags: FlagMap): RetrievalMode {
  const flag = flags[RETRIEVAL_FLAG];
  return flag?.enabled === true && flag.variant === "rag" ? "rag" : "full_context";
}

export interface RetrievalOptions {
  /** The whole manual: always available. */
  full: Retriever;
  /** RAG and its per-IP limit; absent unless RETRIEVER=vector. */
  rag?: { retriever: Retriever; limiter: RateLimiter };
  /** Which games may use RAG (lib/core/rag-games.ts). Absent = every game. */
  ragAllowed?: (gameId: string) => Promise<boolean>;
  /** RETRIEVAL_MODE: fixes the mode (evals, local) and skips the game rule and the flag. */
  forced?: RetrievalMode;
  /** The flag reader; absent without a PostHog key (then full_context). */
  flag?: (distinctId: string) => Promise<RetrievalMode>;
}

export interface RetrievalChoice {
  mode: RetrievalMode;
  retriever: Retriever;
  /** Only in RAG mode: only then does the server pay for embeddings. */
  embeddingLimiter?: RateLimiter;
}

/**
 * Picks this request's retriever. The flag sees the anonymous visitor id the route computed once
 * (anonymousVisitorId: the conversation's session, or the IP without one), never the IP. Order: a
 * lesson from scratch or a follow-up, the fixed mode, the game rule (size and approval), then the flag.
 */
export async function chooseRetrieval(
  opts: RetrievalOptions,
  visitorId: string,
  question = "",
  gameId = "",
  followUp = false,
): Promise<RetrievalChoice> {
  const fullChoice: RetrievalChoice = { mode: "full_context", retriever: opts.full };
  // A lesson from scratch needs almost the whole manual: never RAG, and no flag call.
  // Nor a follow-up: without the rule behind its earlier answer, RAG took right answers back (evals, 2026-12-23).
  if (!opts.rag || followUp || isTeachingRequest(question)) return fullChoice;
  if (!opts.forced && opts.ragAllowed && !(await opts.ragAllowed(gameId))) return fullChoice;
  const mode = opts.forced ?? (opts.flag ? await opts.flag(visitorId) : "full_context");
  return mode === "rag" ? { mode, retriever: opts.rag.retriever, embeddingLimiter: opts.rag.limiter } : fullChoice;
}
