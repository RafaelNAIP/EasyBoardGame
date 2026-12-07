import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { SqlClient } from "./sql";

/**
 * Splits a migration file into statements. Neon over HTTP runs one statement per call,
 * so a statement ends with ";" at the END of a line; "--" comment lines and blank lines are dropped.
 * Keep migrations written that way (no ";" closing a line inside a function body).
 */
export function splitStatements(sqlText: string): string[] {
  const statements: string[] = [];
  let current: string[] = [];
  for (const raw of sqlText.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (line.trim() === "" || line.trim().startsWith("--")) continue;
    if (line.endsWith(";")) {
      current.push(line.slice(0, -1));
      statements.push(current.join("\n").trim());
      current = [];
    } else {
      current.push(line);
    }
  }
  const rest = current.join("\n").trim();
  if (rest) statements.push(rest);
  return statements;
}

/** Applies the `.sql` files of `dir` not yet recorded, in name order. Returns the names applied. */
export async function applyMigrations(sql: SqlClient, dir: string): Promise<string[]> {
  await sql.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())",
  );
  const done = new Set((await sql.query<{ name: string }>("select name from schema_migrations")).map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const applied: string[] = [];
  for (const file of files) {
    if (done.has(file)) continue;
    for (const statement of splitStatements(await readFile(path.join(dir, file), "utf8"))) {
      await sql.query(statement);
    }
    await sql.query("insert into schema_migrations (name) values ($1)", [file]);
    applied.push(file);
  }
  return applied;
}
