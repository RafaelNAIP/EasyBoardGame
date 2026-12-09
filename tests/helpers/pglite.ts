import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import type { SqlClient } from "@/lib/infra/db/sql";
import { applyMigrations } from "@/lib/infra/db/migrate";

export const MIGRATIONS_DIR = path.resolve(__dirname, "../../db/migrations");
const DIMENSIONS = 1536;

/** Real Postgres (WASM, in memory) with pgvector: no network, no Neon. */
export async function memoryPostgres(): Promise<{ pg: PGlite; sql: SqlClient }> {
  const pg = new PGlite({ extensions: { vector } });
  const sql: SqlClient = {
    query: async <T>(text: string, params: unknown[] = []) => (await pg.query<T>(text, params)).rows,
  };
  return { pg, sql };
}

/**
 * PGlite behind the tiny `pg`-style pool Kysely's PostgresDialect expects (connect → query/release),
 * so Better Auth can run on the in-memory Postgres in tests, as it runs on Neon's Pool in production.
 */
export function pgPool(pg: PGlite) {
  const client = {
    query: async (text: string, params: unknown[] = []) => {
      const result = await pg.query(text, params);
      const command = text.trim().split(/\s+/)[0]!.toUpperCase();
      return { rows: result.rows, command, rowCount: result.affectedRows ?? result.rows.length };
    },
    release: () => {},
  };
  return { connect: async () => client, end: async () => {} };
}

export async function migratedPostgres() {
  const db = await memoryPostgres();
  await applyMigrations(db.sql, MIGRATIONS_DIR);
  return db;
}

/** 1536-dim vector pointing at axis `i` (with a small slant to `j`, if given). */
export function axis(i: number, j?: number, slant = 0.3): number[] {
  const v = new Array<number>(DIMENSIONS).fill(0);
  v[i] = 1;
  if (j !== undefined) v[j] = slant;
  return v;
}

export const toVector = (v: number[]) => `[${v.join(",")}]`;

export interface TestChunk {
  ord: number;
  section: string;
  page?: number | null;
  text: string;
  embedding: number[];
  pinned?: boolean;
}

/** Inserts a game and its chunks the way the ingestion does (Phase Py writes the same SQL). */
export async function insertGame(sql: SqlClient, gameId: string, chunks: TestChunk[]) {
  await sql.query(
    `insert into games (id, name, language, manual_hash, embedding_model) values ($1, $2, 'pt-BR', 'hash', 'text-embedding-3-small')`,
    [gameId, gameId],
  );
  for (const c of chunks) {
    await sql.query(
      `insert into chunks (id, game_id, ord, section, page, pinned, text, embedding)
       values ($1, $2, $3, $4, $5, $6, $7, $8::vector)`,
      [`${gameId}#${c.ord}`, gameId, c.ord, c.section, c.page ?? null, c.pinned ?? false, c.text, toVector(c.embedding)],
    );
  }
}
