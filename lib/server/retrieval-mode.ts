import type { RateLimiter } from "../core/ports";
import type { Retriever } from "../core/retriever";
import { isTeachingRequest } from "../core/answer-mode";
import { anonymousVisitorId, posthogFlags, type FlagMap, type PosthogFlagOptions } from "./flags";

/** How the manual reaches the model: whole (cached) or only the chunks found by the search. */
export type RetrievalMode = "full_context" | "rag";

/** The PostHog feature flag that picks the mode per visitor (Phase R; experiment in Phase X). */
export const RETRIEVAL_FLAG = "retrieval_mode";

export type { PosthogFlagOptions } from "./flags";

/** retrieval_mode from a visitor's flags: rag only when the flag is on with the rag variant. */
export function retrievalModeOf(flags: FlagMap): RetrievalMode {
  const flag = flags[RETRIEVAL_FLAG];
  return flag?.enabled === true && flag.variant === "rag" ? "rag" : "full_context";
}

/**
 * Reads retrieval_mode from PostHog (see posthogFlags). Never throws: any failure, timeout, quota
 * limit or unknown variant means full_context, the mode that always works.
 */
export function posthogRetrievalFlag(opts: PosthogFlagOptions): (distinctId: string) => Promise<RetrievalMode> {
  const flags = posthogFlags(opts);
  return async (distinctId) => retrievalModeOf(await flags(distinctId));
}

export interface RetrievalOptions {
  /** The whole manual: always available. */
  full: Retriever;
  /** RAG and its per-IP limit; absent unless RETRIEVER=vector. */
  rag?: { retriever: Retriever; limiter: RateLimiter };
  /** RETRIEVAL_MODE: fixes the mode (evals, local) and skips the flag. */
  forced?: RetrievalMode;
  /** The flag reader; absent without a PostHog key (then full_context). */
  flag?: (distinctId: string) => Promise<RetrievalMode>;
  /** HMAC secret for the anonymous id sent to PostHog. */
  secret: string;
}

export interface RetrievalChoice {
  mode: RetrievalMode;
  retriever: Retriever;
  /** Only in RAG mode: only then does the server pay for embeddings. */
  embeddingLimiter?: RateLimiter;
}

/** Picks this request's retriever. The flag sees an anonymous id (HMAC of the IP), never the IP. */
export async function chooseRetrieval(
  opts: RetrievalOptions,
  ip: string | null,
  question = "",
  sessionId: string | null = null,
): Promise<RetrievalChoice> {
  const fullChoice: RetrievalChoice = { mode: "full_context", retriever: opts.full };
  // A lesson from scratch needs almost the whole manual: never RAG, and no flag call.
  if (!opts.rag || isTeachingRequest(question)) return fullChoice;
  // Phase X: the session (one conversation) when there is one, so the chat never switches variant.
  const mode =
    opts.forced ?? (opts.flag ? await opts.flag(anonymousVisitorId(ip, sessionId, opts.secret)) : "full_context");
  return mode === "rag" ? { mode, retriever: opts.rag.retriever, embeddingLimiter: opts.rag.limiter } : fullChoice;
}
