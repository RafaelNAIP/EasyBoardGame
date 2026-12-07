/**
 * Minimal SQL port: one parameterized statement per call, rows back.
 * Adapters: Neon HTTP (production, lib/server/container.ts) and PGlite (tests, in memory).
 */
export interface SqlClient {
  query<T = Record<string, unknown>>(text: string, params?: unknown[]): Promise<T[]>;
}
