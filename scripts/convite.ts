// Manages the invites of the free test (npm run convite ...). Uses DATABASE_URL_UNPOOLED (or DATABASE_URL)
// from .env.local; FREE_TIER_SECRET (same file) only unlocks the month spend in "listar". Never prints
// the database address or the secret. The QR codes are made locally, in the git-ignored convites/ folder.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import nextEnv from "@next/env";
import { neonSql } from "../lib/infra/db/neon";
import { PgInviteStore } from "../lib/infra/pg-invite-store";
import { PgUsageStore } from "../lib/infra/pg-usage-store";
import { freeKeys } from "../lib/server/free-person";
import { checkNpmKeptFlags, DEFAULT_SITE_URL } from "../lib/server/invite-admin";
import { runConvite } from "../lib/server/invite-cli";

try {
  checkNpmKeptFlags(process.env);
} catch (err) {
  console.error(err instanceof Error ? err.message : "Falhou.");
  process.exit(1);
}

// @next/env is CommonJS: under tsx's ESM loader only the default export exists.
nextEnv.loadEnvConfig(process.cwd());
const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.error("Defina DATABASE_URL (ou DATABASE_URL_UNPOOLED) no .env.local");
  process.exit(1);
}
const secret = process.env.FREE_TIER_SECRET?.trim();
const sql = neonSql(url);
const usage = secret && secret.length >= 32 ? new PgUsageStore(sql, { secret: freeKeys(secret).counters }) : null;

runConvite(process.argv.slice(2), {
  invites: new PgInviteStore(sql),
  usage,
  questions: usage,
  now: () => new Date(),
  defaultUrl: process.env.SITE_URL?.trim() || DEFAULT_SITE_URL,
  qrDir: "convites",
  log: (line) => console.log(line),
  writeFile: async (file, content) => {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, content, "utf8");
  },
}).catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : "Falhou.");
  process.exit(1);
});
