import { neon } from "@neondatabase/serverless";
import type { SqlClient } from "./sql";

/**
 * SqlClient over Neon's HTTP driver: one fetch per statement, no open connection, works on
 * serverless functions. Use the pooled DATABASE_URL here; migrations use DATABASE_URL_UNPOOLED.
 */
export function neonSql(url: string): SqlClient {
  const sql = neon(url);
  return {
    query: async <T>(text: string, params: unknown[] = []) => (await sql.query(text, params)) as T[],
  };
}
