import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import type { PGlite } from "@electric-sql/pglite";
import type { AuthConfig } from "@/lib/env";
import { authOptions } from "@/lib/server/auth";
import type { SqlClient } from "@/lib/infra/db/sql";
import { migratedPostgres, pgPool } from "../../helpers/pglite";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase C6: "Excluir minha conta" (LGPD) through Better Auth's own /delete-user, on a real Postgres
// (PGlite). Accounts have no password, so Better Auth accepts it only with a recent session.

const SITE = "https://easyboardgame.example";
const CFG: AuthConfig = {
  secret: "s".repeat(32),
  baseURL: SITE,
  databaseUrl: "postgresql://u:p@h/db",
  google: { clientId: "google-id", clientSecret: "google-secret" },
  github: { clientId: "github-id", clientSecret: "github-secret" },
};
const DAY = 24 * 60 * 60 * 1000;

let pg: PGlite;
let sql: SqlClient;
let auth: ReturnType<typeof betterAuth>;

beforeEach(async () => {
  ({ pg, sql } = await migratedPostgres());
  auth = betterAuth(authOptions(CFG, pgPool(pg)));
  for (const [id, name] of [
    ["u1", "Ana"],
    ["u2", "Bia"],
  ]) {
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ($1, $2, $3, true)`, [id, name, `${id}@x.test`]);
    await sql.query(`insert into favorites (user_id, game_id, created_at) values ($1, 'azul', now())`, [id]);
    await sql.query(
      `insert into account (id, "accountId", "providerId", "userId", "updatedAt") values ($1, $2, 'github', $3, now())`,
      [`a-${id}`, `gh-${id}`, id],
    );
  }
});

/** The session cookie a browser holds; `createdAt` in the past makes the session not fresh. */
async function sessionCookie(userId: string, createdAt?: Date) {
  const ctx = await auth.$context;
  const session = await ctx.internalAdapter.createSession(userId, false, createdAt ? { createdAt } : undefined, true);
  const signature = createHmac("sha256", CFG.secret).update(session.token).digest("base64");
  return `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

function deleteUser({ cookie, origin = SITE }: { cookie?: string; origin?: string } = {}) {
  return auth.handler(
    new Request(`${SITE}/api/auth/delete-user`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}) },
      body: "{}",
    }),
  );
}

async function count(table: string, userColumn: string, userId: string) {
  const rows = await sql.query<{ n: string }>(`select count(*)::text as n from ${table} where ${userColumn} = $1`, [userId]);
  return Number(rows[0]?.n);
}

async function everything(userId: string) {
  return {
    user: await count(`"user"`, "id", userId),
    sessions: await count("session", `"userId"`, userId),
    accounts: await count("account", `"userId"`, userId),
    favorites: await count("favorites", "user_id", userId),
  };
}

describe("excluir minha conta (C6)", () => {
  it("com sessão recente: apaga pessoa, sessões, contas ligadas e favoritos; só dela", async () => {
    const cookie = await sessionCookie("u1");
    await sessionCookie("u1"); // a second device
    await sessionCookie("u2");
    const res = await deleteUser({ cookie });
    expect(res.status).toBe(200);
    expect(await everything("u1")).toEqual({ user: 0, sessions: 0, accounts: 0, favorites: 0 });
    expect(await everything("u2")).toEqual({ user: 1, sessions: 1, accounts: 1, favorites: 1 });
  });

  it("a resposta apaga o cookie da sessão no navegador", async () => {
    const res = await deleteUser({ cookie: await sessionCookie("u1") });
    const ctx = await auth.$context;
    const setCookie = res.headers.getSetCookie().find((c) => c.startsWith(`${ctx.authCookies.sessionToken.name}=`));
    expect(setCookie).toMatch(/Max-Age=0/i);
  });

  it("sem sessão: 401 e nada é apagado", async () => {
    const res = await deleteUser();
    expect(res.status).toBe(401);
    expect(await everything("u1")).toEqual({ user: 1, sessions: 0, accounts: 1, favorites: 1 });
  });

  it("sessão de mais de 1 dia: recusa com SESSION_EXPIRED (entrar de novo) e nada é apagado", async () => {
    const res = await deleteUser({ cookie: await sessionCookie("u1", new Date(Date.now() - 2 * DAY)) });
    expect(res.status).toBe(400);
    expect(((await res.json()) as { code?: string }).code).toBe("SESSION_EXPIRED");
    expect((await everything("u1")).user).toBe(1);
  });

  it("pedido vindo de outro site: recusado e nada é apagado", async () => {
    const res = await deleteUser({ cookie: await sessionCookie("u1"), origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect((await everything("u1")).favorites).toBe(1);
  });
});
