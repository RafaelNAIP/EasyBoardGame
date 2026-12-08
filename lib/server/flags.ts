import { createHmac } from "node:crypto";

/** One flag as PostHog's /flags?v=2 returns it. */
export interface FlagValue {
  enabled?: boolean;
  variant?: unknown;
}
/** Every flag of one visitor, by key. Empty when PostHog failed. */
export type FlagMap = Record<string, FlagValue>;

export interface PosthogFlagOptions {
  host: string;
  /** The project's public key (the same one the browser uses). */
  key: string;
  fetch?: typeof fetch;
  /** Past this, the request goes on with every flag at its default. */
  timeoutMs?: number;
  /** How long one visitor's answer is reused, so PostHog is asked once per visit, not per question. */
  cacheMs?: number;
  now?: () => number;
}

/**
 * Reads every feature flag of a visitor from PostHog's /flags endpoint (no SDK: one POST), so
 * retrieval_mode and answer_style cost one call. Never throws: any failure, timeout or quota limit
 * gives an empty map, and each reader falls back to its safe default.
 */
export function posthogFlags(opts: PosthogFlagOptions): (distinctId: string) => Promise<FlagMap> {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 800;
  const cacheMs = opts.cacheMs ?? 5 * 60_000;
  const now = opts.now ?? Date.now;
  const cache = new Map<string, { flags: FlagMap; until: number }>();

  async function ask(distinctId: string): Promise<FlagMap> {
    try {
      const res = await doFetch(`${opts.host}/flags?v=2`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ api_key: opts.key, distinct_id: distinctId }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) return {};
      const data = (await res.json()) as { flags?: unknown };
      return typeof data.flags === "object" && data.flags !== null ? (data.flags as FlagMap) : {};
    } catch {
      return {};
    }
  }

  return async (distinctId) => {
    const hit = cache.get(distinctId);
    if (hit && hit.until > now()) return hit.flags;
    const flags = await ask(distinctId);
    cache.set(distinctId, { flags, until: now() + cacheMs });
    return flags;
  };
}

/**
 * The anonymous id every flag sees: HMAC of the conversation's session id (Phase X) or, without one,
 * of the IP. Never the session id or the IP themselves; "session:" keeps the two from colliding.
 */
export function anonymousVisitorId(ip: string | null, sessionId: string | null, secret: string): string {
  const visitor = sessionId ? `session:${sessionId}` : (ip ?? "unknown");
  return `anon_${createHmac("sha256", secret).update(visitor).digest("hex").slice(0, 32)}`;
}
