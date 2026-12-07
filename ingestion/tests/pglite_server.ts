// Test-only Postgres for pytest: PGlite (in memory, with pgvector) behind the Postgres wire
// protocol, with the project's real migrations applied. Prints "PORT=<n>" once ready.
// Started by tests/conftest.py with `npx tsx`; no Docker, no network.
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { applyMigrations } from "../../lib/infra/db/migrate";

async function main() {
  const db = await PGlite.create({ extensions: { vector } });
  await applyMigrations(
    { query: async <T>(text: string, params: unknown[] = []) => (await db.query<T>(text, params)).rows },
    // Started with cwd = repo root (conftest.py).
    path.resolve("db/migrations"),
  );
  const server = new PGLiteSocketServer({ db, port: 0, host: "127.0.0.1" });
  await server.start();
  const port = server.getServerConn().split(":").pop();
  console.log(`PORT=${port}`);
  const stop = () => void server.stop().finally(() => process.exit(0));
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
  process.stdin.on("end", stop); // parent died: stdin closes
  process.stdin.resume();
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
