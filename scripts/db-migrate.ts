// Applies db/migrations/*.sql to Neon (npm run db:migrate). Uses DATABASE_URL_UNPOOLED from
// .env.local (direct connection, recommended by Neon for schema changes). Never prints the URL.
import path from "node:path";
import nextEnv from "@next/env";
import { applyMigrations } from "../lib/infra/db/migrate";
import { neonSql } from "../lib/infra/db/neon";

// @next/env is CommonJS: under tsx's ESM loader only the default export exists.
nextEnv.loadEnvConfig(process.cwd());
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("Defina DATABASE_URL_UNPOOLED (ou DATABASE_URL) no .env.local");
  process.exit(1);
}

applyMigrations(neonSql(url), path.resolve("db/migrations")).then(
  (applied) =>
    console.log(applied.length ? `Migrações aplicadas: ${applied.join(", ")}` : "Banco já está em dia: nada a aplicar."),
  (err: unknown) => {
    console.error("Falha ao migrar:", err instanceof Error ? err.message : err);
    process.exit(1);
  },
);
