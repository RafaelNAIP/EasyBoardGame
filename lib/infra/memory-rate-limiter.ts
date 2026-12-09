import type { RateLimiter, RateLimitResult } from "../core/ports";

export interface MemoryRateLimiterOptions {
  /** Requests allowed per key in one window. */
  limit: number;
  windowSeconds: number;
  /** Clock in ms (tests). Default: Date.now. */
  now?: () => number;
}

/**
 * Fixed-window counter in this process's memory. Only for the Playwright E2E (E2E_QUESTION_LIMIT):
 * a deploy runs many instances, so real limits use the shared database (PgRateLimiter).
 */
export class MemoryRateLimiter implements RateLimiter {
  private windowStart = 0;
  private readonly hits = new Map<string, number>();

  constructor(private readonly opts: MemoryRateLimiterOptions) {}

  async hit(key: string): Promise<RateLimitResult> {
    const now = (this.opts.now ?? Date.now)();
    const windowMs = this.opts.windowSeconds * 1000;
    const start = Math.floor(now / windowMs) * windowMs;
    if (start !== this.windowStart) {
      this.windowStart = start;
      this.hits.clear();
    }
    const count = (this.hits.get(key) ?? 0) + 1;
    this.hits.set(key, count);
    if (count <= this.opts.limit) return { allowed: true, retryAfterSeconds: 0 };
    return { allowed: false, retryAfterSeconds: Math.ceil((start + windowMs - now) / 1000) };
  }
}
