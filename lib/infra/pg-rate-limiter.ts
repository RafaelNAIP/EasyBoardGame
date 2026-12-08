import { createHmac } from "node:crypto";
import type { RateLimiter, RateLimitResult } from "../core/ports";
import type { SqlClient } from "./db/sql";

export interface PgRateLimiterOptions {
  /** Requests allowed per key in one window. */
  limit: number;
  windowSeconds: number;
  /** HMAC secret: the table stores a keyed hash, so a leaked table doesn't reveal IPs. */
  secret: string;
  /** Clock in ms (tests). Default: Date.now. */
  now?: () => number;
}

/**
 * Fixed-window counter in Postgres, shared by every serverless instance. One statement per hit:
 * deletes past windows, then increments (or creates) this key's row atomically.
 */
export class PgRateLimiter implements RateLimiter {
  constructor(
    private readonly sql: SqlClient,
    private readonly opts: PgRateLimiterOptions,
  ) {}

  async hit(key: string): Promise<RateLimitResult> {
    const now = (this.opts.now ?? Date.now)();
    const windowMs = this.opts.windowSeconds * 1000;
    const windowStart = Math.floor(now / windowMs) * windowMs;
    const rows = await this.sql.query<{ hits: number }>(
      `with gc as (delete from rate_limits where window_start < $2::timestamptz),
       up as (
         insert into rate_limits (key, window_start, hits) values ($1, $2::timestamptz, 1)
         on conflict (key, window_start) do update set hits = rate_limits.hits + 1
         returning hits
       )
       select hits from up`,
      [this.hash(key), new Date(windowStart).toISOString()],
    );
    const hits = Number(rows[0]?.hits ?? 0);
    if (hits <= this.opts.limit) return { allowed: true, retryAfterSeconds: 0 };
    return { allowed: false, retryAfterSeconds: Math.ceil((windowStart + windowMs - now) / 1000) };
  }

  private hash(key: string): string {
    return createHmac("sha256", this.opts.secret).update(key).digest("hex");
  }
}
