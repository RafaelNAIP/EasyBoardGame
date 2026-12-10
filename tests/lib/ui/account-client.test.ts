import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import type { PGlite } from "@electric-sql/pglite";
import type { AuthConfig } from "@/lib/env";
import { authOptions, handleAuth } from "@/lib/server/auth";
import { AccountError, accountClient } from "@/lib/ui/account-client";
import type { SqlClient } from "@/lib/infra/db/sql";
import { migratedPostgres, pgPool } from "../../helpers/pglite";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase C5: the browser side of the login talks to the real Better Auth routes (PGlite, no network).

const SITE = "https://easyboardgame.example";
const CFG: AuthConfig = {
  secret: "s".repeat(32),
  baseURL: SITE,
  databaseUrl: "postgresql://u:p@h/db",
  google: { clientId: "google-id", clientSecret: "google-secret" },
  github: { clientId: "github-id", clientSecret: "github-secret" },
};

let pg: PGlite;
let sql: SqlClient;

beforeEach(async () => {
  ({ pg, sql } = await migratedPostgres());
});

/** A browser on the site: same origin on every request, optionally holding a session cookie. */
function browser(auth: ReturnType<typeof betterAuth> | null, cookie?: string) {
  const seen: Request[] = [];
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set("origin", SITE);
    if (cookie) headers.set("cookie", cookie);
    const req = new Request(new URL(String(input), SITE), { ...init, headers });
    seen.push(req.clone());
    return handleAuth(req, auth);
  };
  return { client: accountClient(fetchFn as typeof fetch), seen };
}

async function sessionCookie(a: ReturnType<typeof betterAuth>, userId: string, createdAt?: Date) {
  const ctx = await a.$context;
  const session = await ctx.internalAdapter.createSession(userId, false, createdAt ? { createdAt } : undefined, true);
  const signature = createHmac("sha256", CFG.secret)
    .update(session.token)
    .digest("base64");
  return `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

describe("accountClient.load (quem está no navegador)", () => {
  it("login desligado (503) → off", async () => {
    expect(await browser(null).client.load()).toEqual({ status: "off" });
  });

  it("sem sessão → signed-out", async () => {
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    expect(await browser(a).client.load()).toEqual({ status: "signed-out" });
  });

  it("com sessão → signed-in com nome e foto, sem e-mail", async () => {
    await sql.query(
      `insert into "user" (id, name, email, "emailVerified", image) values ('u1', 'Ana Lima', 'ana@x.test', true, 'https://img.test/ana.png')`,
    );
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    const account = await browser(
      a,
      await sessionCookie(a, "u1"),
    ).client.load();
    expect(account).toEqual({
      status: "signed-in",
      name: "Ana Lima",
      image: "https://img.test/ana.png",
    });
    expect(JSON.stringify(account)).not.toContain("ana@x.test");
  });

  it("pessoa sem foto → image null", async () => {
    await sql.query(
      `insert into "user" (id, name, email, "emailVerified") values ('u1', 'Bia', 'bia@x.test', true)`,
    );
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    expect(
      await browser(a, await sessionCookie(a, "u1")).client.load(),
    ).toEqual({
      status: "signed-in",
      name: "Bia",
      image: null,
    });
  });

  it("erro do servidor ou de rede → off (o cabeçalho só esconde o login)", async () => {
    const down = accountClient(
      (async () => new Response("x", { status: 500 })) as typeof fetch,
    );
    expect(await down.load()).toEqual({ status: "off" });
    const offline = accountClient((async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    expect(await offline.load()).toEqual({ status: "off" });
  });
});

describe("accountClient.signIn", () => {
  it.each(["google", "github"] as const)(
    "%s: devolve o endereço do provedor para onde o navegador vai",
    async (provider) => {
      const a = betterAuth(authOptions(CFG, pgPool(pg)));
      const url = await browser(a).client.signIn(provider, "/pt-BR");
      const host = provider === "google" ? "accounts.google.com" : "github.com";
      expect(new URL(url).hostname).toBe(host);
    },
  );

  it("a volta depois do login fica no próprio site (callbackURL relativa)", async () => {
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    const { client, seen } = browser(a);
    await client.signIn("github", "/en");
    const [req] = seen;
    expect(req?.method).toBe("POST");
    expect(new URL(req!.url).pathname).toBe("/api/auth/sign-in/social");
    expect(await req!.json()).toEqual({
      provider: "github",
      callbackURL: "/en",
    });
  });

  it("login desligado → erro (não devolve endereço)", async () => {
    await expect(
      browser(null).client.signIn("google", "/pt-BR"),
    ).rejects.toThrow();
  });
});

describe("accountClient.signOut", () => {
  it("encerra a sessão: depois disso load() dá signed-out", async () => {
    await sql.query(
      `insert into "user" (id, name, email, "emailVerified") values ('u1', 'Ana', 'ana@x.test', true)`,
    );
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    const cookie = await sessionCookie(a, "u1");
    await browser(a, cookie).client.signOut();
    // The session row is gone, so even the old cookie no longer counts.
    expect(await browser(a, cookie).client.load()).toEqual({
      status: "signed-out",
    });
  });

  it("falha do servidor → erro", async () => {
    const down = accountClient(
      (async () => new Response("x", { status: 500 })) as typeof fetch,
    );
    await expect(down.signOut()).rejects.toThrow();
  });
});

// Phase C6: the "Sua conta" page.
describe("accountClient.loadProfile (página Sua conta)", () => {
  it("logado: nome, e-mail e foto (só esta página mostra o e-mail)", async () => {
    await sql.query(
      `insert into "user" (id, name, email, "emailVerified", image) values ('u1', 'Ana Lima', 'ana@x.test', true, 'https://img.test/ana.png')`,
    );
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    expect(await browser(a, await sessionCookie(a, "u1")).client.loadProfile()).toEqual({
      status: "signed-in",
      name: "Ana Lima",
      email: "ana@x.test",
      image: "https://img.test/ana.png",
    });
  });

  it("sem sessão → signed-out; login desligado → off", async () => {
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    expect(await browser(a).client.loadProfile()).toEqual({ status: "signed-out" });
    expect(await browser(null).client.loadProfile()).toEqual({ status: "off" });
  });
});

describe("accountClient.deleteAccount", () => {
  beforeEach(async () => {
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ('u1', 'Ana', 'ana@x.test', true)`);
    await sql.query(`insert into favorites (user_id, game_id, created_at) values ('u1', 'azul', now())`);
  });

  it("sessão recente: apaga a conta (e os favoritos)", async () => {
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    const cookie = await sessionCookie(a, "u1");
    await browser(a, cookie).client.deleteAccount();
    expect(await sql.query(`select id from "user"`)).toEqual([]);
    expect(await sql.query(`select user_id from favorites`)).toEqual([]);
    expect(await browser(a, cookie).client.load()).toEqual({ status: "signed-out" });
  });

  it("sessão antiga: AccountError session_expired, e a conta fica", async () => {
    const a = betterAuth(authOptions(CFG, pgPool(pg)));
    const cookie = await sessionCookie(a, "u1", new Date(Date.now() - 2 * 24 * 60 * 60 * 1000));
    const err = await browser(a, cookie).client.deleteAccount().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AccountError);
    expect((err as AccountError).code).toBe("session_expired");
    expect(await sql.query(`select id from "user"`)).toEqual([{ id: "u1" }]);
  });

  it("outros erros e rede: AccountError failed", async () => {
    const down = accountClient((async () => new Response("x", { status: 500 })) as typeof fetch);
    expect(((await down.deleteAccount().catch((e: unknown) => e)) as AccountError).code).toBe("failed");
    const offline = accountClient((async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    const err = await offline.deleteAccount().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AccountError);
    expect((err as AccountError).code).toBe("failed");
  });
});
