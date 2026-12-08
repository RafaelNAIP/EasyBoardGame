import { createHmac } from "node:crypto";
import type { RateLimiter } from "../core/ports";
import type { Retriever } from "../core/retriever";
import { isTeachingRequest } from "../core/answer-mode";

/** How the manual reaches the model: whole (cached) or only the chunks found by the search. */
export type RetrievalMode = "full_context" | "rag";

/** The PostHog feature flag that picks the mode per visitor (Phase R; experiment in Phase X). */
export const RETRIEVAL_FLAG = "retrieval_mode";

export interface PosthogFlagOptions {
  host: string;
  /** The project's public key (the same one the browser uses). */
  key: string;
  fetch?: typeof fetch;
  /** Past this, the question goes on with full_context. */
  timeoutMs?: number;
  /** How long one visitor's answer is reused, so PostHog is asked once per visit, not per question. */
  cacheMs?: number;
  now?: () => number;
}

/**
 * Reads retrieval_mode from PostHog's /flags endpoint (no SDK: one POST). Never throws: any
 * failure, timeout, quota limit or unknown variant means full_context, the mode that always works.
 */
export function posthogRetrievalFlag(opts: PosthogFlagOptions): (distinctId: string) => Promise<RetrievalMode> {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 800;
  const cacheMs = opts.cacheMs ?? 5 * 60_000;
  const now = opts.now ?? Date.now;
  const cache = new Map<string, { mode: RetrievalMode; until: number }>();

  async function ask(distinctId: string): Promise<RetrievalMode> {
    try {
      const res = await doFetch(`${opts.host}/flags?v=2`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ api_key: opts.key, distinct_id: distinctId }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return "full_context";
      const data = (await res.json()) as { flags?: Record<string, { enabled?: boolean; variant?: unknown }> };
      const flag = data.flags?.[RETRIEVAL_FLAG];
      return flag?.enabled === true && flag.variant === "rag" ? "rag" : "full_context";
    } catch {
      return "full_context";
    }
  }

  return async (distinctId) => {
    const hit = cache.get(distinctId);
    if (hit && hit.until > now()) return hit.mode;
    const mode = await ask(distinctId);
    cache.set(distinctId, { mode, until: now() + cacheMs });
    return mode;
  };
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
  const visitor = sessionId ? `session:${sessionId}` : (ip ?? "unknown");
  const mode = opts.forced ?? (opts.flag ? await opts.flag(anonymousId(visitor, opts.secret)) : "full_context");
  return mode === "rag" ? { mode, retriever: opts.rag.retriever, embeddingLimiter: opts.rag.limiter } : fullChoice;
}

function anonymousId(ip: string, secret: string): string {
  return `anon_${createHmac("sha256", secret).update(ip).digest("hex").slice(0, 32)}`;
}
