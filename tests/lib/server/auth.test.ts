import { createHmac } from "node:crypto";
import { format } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import type { AuthConfig } from "@/lib/env";
import { authOptions, handleAuth, sessionUserId } from "@/lib/server/auth";
import type { SqlClient } from "@/lib/infra/db/sql";
import type { PGlite } from "@electric-sql/pglite";
import { migratedPostgres, pgPool } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase C3: Better Auth on a real Postgres (PGlite), with the project's own migrations.
// No network: signing in stops at the redirect to Google/GitHub, which is what the site controls.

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

function auth(cfg: AuthConfig = CFG) {
  return betterAuth(authOptions(cfg, pgPool(pg)));
}

function signIn(
  provider: string,
  cfg: AuthConfig = CFG,
  { origin = cfg.baseURL, cookie, callbackURL = "/pt-BR" }: { origin?: string; cookie?: string; callbackURL?: string } = {},
) {
  return auth(cfg).handler(
    new Request(`${cfg.baseURL}/api/auth/sign-in/social`, {
      method: "POST",
      headers: { "content-type": "application/json", origin, ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ provider, callbackURL }),
    }),
  );
}

describe("tabelas do login", () => {
  it("depois das migrações do projeto o Better Auth não acha nada faltando", async () => {
    const plan = await getMigrations(authOptions(CFG, pgPool(pg)), { throwOnUnsafe: false });
    expect(plan.toBeCreated).toEqual([]);
    expect(plan.toBeAdded).toEqual([]);
    expect(plan.toBeAddedIndexes).toEqual([]);
  });

  it("índices das buscas por pessoa e por código de verificação existem", async () => {
    const rows = await sql.query<{ indexname: string }>(
      `select indexname from pg_indexes where indexname like '%_idx' and tablename in ('session', 'account', 'verification') order by indexname`,
    );
    expect(rows.map((r) => r.indexname)).toEqual([
      "account_userId_idx",
      "session_userId_idx",
      "verification_identifier_idx",
    ]);
  });

  it("apagar a conta apaga sessões, contas ligadas e favoritos", async () => {
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ('u1', 'Ana', 'ana@x.test', true)`);
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ('u2', 'Bia', 'bia@x.test', true)`);
    await sql.query(`insert into favorites (user_id, game_id, created_at) values ('u1', 'azul', now()), ('u2', 'azul', now())`);
    await sql.query(
      `insert into session (id, "expiresAt", token, "updatedAt", "userId") values ('s1', now(), 't1', now(), 'u1')`,
    );
    await sql.query(
      `insert into account (id, "accountId", "providerId", "userId", "updatedAt") values ('a1', 'gh1', 'github', 'u1', now())`,
    );
    await sql.query(`delete from "user" where id = 'u1'`);
    expect(await sql.query("select user_id from favorites")).toEqual([{ user_id: "u2" }]);
    expect(await sql.query("select id from session")).toEqual([]);
    expect(await sql.query("select id from account")).toEqual([]);
  });

  it("favorito de usuário que não existe é recusado pelo banco", async () => {
    await expect(
      sql.query(`insert into favorites (user_id, game_id, created_at) values ('fantasma', 'azul', now())`),
    ).rejects.toThrow(/foreign key/i);
  });
});

describe("entrar com Google ou GitHub", () => {
  it.each([
    ["github", "https://github.com/login/oauth/authorize", "github-id"],
    ["google", "https://accounts.google.com/o/oauth2/v2/auth", "google-id"],
  ])("%s: manda para a tela do provedor com o retorno no próprio site", async (provider, authorize, clientId) => {
    const res = await signIn(provider);
    expect(res.status).toBe(200);
    const body = (await res.json()) as { url: string; redirect: boolean };
    expect(body.redirect).toBe(true);
    const url = new URL(body.url);
    expect(`${url.origin}${url.pathname}`).toBe(authorize);
    expect(url.searchParams.get("client_id")).toBe(clientId);
    expect(url.searchParams.get("redirect_uri")).toBe(`${SITE}/api/auth/callback/${provider}`);
    expect(url.searchParams.get("state")).toMatch(/.{16,}/);
  });

  it("provedor que não está configurado é recusado", async () => {
    const res = await signIn("discord");
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
  });

  // Better Auth checks the Origin only when the browser sends cookies: a cookieless request
  // carries no session, so another site gains nothing by forging it.
  it("pedido de outro site com os cookies da pessoa é recusado (CSRF)", async () => {
    const res = await signIn("github", CFG, { origin: "https://site-malicioso.example", cookie: "qualquer=1" });
    expect(res.status).toBe(403);
    const ok = await signIn("github", CFG, { cookie: "qualquer=1" });
    expect(ok.status).toBe(200);
  });

  it("depois de entrar, só volta para páginas do próprio site (sem redirecionamento aberto)", async () => {
    const res = await signIn("github", CFG, { callbackURL: "https://site-malicioso.example/roubar" });
    expect(res.status).toBe(403);
  });

  it("cookies em https: HttpOnly, Secure, SameSite=Lax e prefixo __Secure-", async () => {
    const res = await signIn("github");
    const cookies = res.headers.getSetCookie();
    expect(cookies.length).toBeGreaterThan(0);
    for (const c of cookies) {
      expect(c).toMatch(/^__Secure-/);
      expect(c).toMatch(/;\s*HttpOnly/i);
      expect(c).toMatch(/;\s*Secure/i);
      expect(c).toMatch(/;\s*SameSite=Lax/i);
    }
  });

  it("em http://localhost os cookies não exigem Secure (dev local), mas seguem HttpOnly e Lax", async () => {
    const res = await signIn("github", { ...CFG, baseURL: "http://localhost:3100" });
    const cookies = res.headers.getSetCookie();
    expect(cookies.length).toBeGreaterThan(0);
    for (const c of cookies) {
      expect(c).not.toMatch(/;\s*Secure/i);
      expect(c).toMatch(/;\s*HttpOnly/i);
      expect(c).toMatch(/;\s*SameSite=Lax/i);
    }
  });
});

describe("privacidade", () => {
  it("a sessão não guarda IP nem navegador", async () => {
    const ctx = await auth().$context;
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ('u1', 'Ana', 'ana@x.test', true)`);
    await ctx.internalAdapter.createSession("u1", false, { ipAddress: "203.0.113.9", userAgent: "Navegador/1.0" });
    expect(await sql.query(`select "ipAddress", "userAgent" from session`)).toEqual([
      { ipAddress: null, userAgent: null },
    ]);
  });

  it("tokens do provedor são guardados cifrados e a telemetria do Better Auth fica desligada", () => {
    const options = authOptions(CFG, pgPool(pg));
    expect(options.account?.encryptOAuthTokens).toBe(true);
    expect(options.telemetry?.enabled).toBe(false);
  });

  describe("log", () => {
    let errors: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      errors = vi.spyOn(console, "error").mockImplementation(() => {});
    });
    afterEach(() => errors.mockRestore());

    it("não leva e-mail, token nem os dados extras do Better Auth", () => {
      const log = authOptions(CFG, pgPool(pg)).logger!.log!;
      log("error", "Falha ao criar sessão para ana@x.test", { token: "tok-secreto", email: "bia@x.test" });
      // format() prints objects field by field, as the real console does.
      const printed = errors.mock.calls.map((call) => format(...call)).join(" ");
      expect(printed).toContain("[auth]");
      expect(printed).toContain("Falha ao criar sessão");
      expect(printed).not.toContain("ana@x.test");
      expect(printed).not.toContain("bia@x.test");
      expect(printed).not.toContain("tok-secreto");
    });
  });
});

/** The session cookie a browser would hold after signing in (same signing as Better Auth). */
async function sessionCookie(a: ReturnType<typeof auth>, userId: string, expiresAt?: Date) {
  const ctx = await a.$context;
  // Better Auth applies override fields only with overrideAll = true.
  const session = await ctx.internalAdapter.createSession(userId, false, expiresAt ? { expiresAt } : undefined, true);
  const signature = createHmac("sha256", CFG.secret).update(session.token).digest("base64");
  return `${ctx.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
}

describe("sessionUserId (quem está logado)", () => {
  beforeEach(async () => {
    await sql.query(`insert into "user" (id, name, email, "emailVerified") values ('u1', 'Ana', 'ana@x.test', true)`);
  });

  function withCookie(cookie?: string) {
    return new Request(`${SITE}/api/favoritos`, { headers: cookie ? { cookie } : {} });
  }

  it("com o cookie da sessão devolve o id da pessoa", async () => {
    const a = auth();
    expect(await sessionUserId(a)(withCookie(await sessionCookie(a, "u1")))).toBe("u1");
  });

  it("sem cookie devolve null", async () => {
    expect(await sessionUserId(auth())(withCookie())).toBeNull();
  });

  it("cookie com assinatura trocada devolve null", async () => {
    const a = auth();
    const cookie = await sessionCookie(a, "u1");
    expect(await sessionUserId(a)(withCookie(cookie.slice(0, -6) + "AAAA%3D"))).toBeNull();
  });

  it("sessão vencida devolve null", async () => {
    const a = auth();
    const cookie = await sessionCookie(a, "u1", new Date(Date.now() - 60_000));
    expect(await sessionUserId(a)(withCookie(cookie))).toBeNull();
  });

  it("sessão de conta apagada devolve null", async () => {
    const a = auth();
    const cookie = await sessionCookie(a, "u1");
    await sql.query(`delete from "user" where id = 'u1'`);
    expect(await sessionUserId(a)(withCookie(cookie))).toBeNull();
  });
});

describe("handleAuth (rota /api/auth/*)", () => {
  it("login desligado: 503 com code estável, em português por padrão", async () => {
    const res = await handleAuth(new Request(`${SITE}/api/auth/get-session`), null);
    expect(res.status).toBe(503);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ code: "auth_disabled", error: "O login está desligado neste servidor." });
  });

  it("login desligado em inglês com ?locale=en", async () => {
    const res = await handleAuth(new Request(`${SITE}/api/auth/get-session?locale=en`), null);
    expect(await res.json()).toEqual({ code: "auth_disabled", error: "Sign-in is turned off on this server." });
  });

  it("login ligado: entrega o pedido ao Better Auth e devolve a resposta dele", async () => {
    const seen: string[] = [];
    const res = await handleAuth(new Request(`${SITE}/api/auth/get-session`), {
      api: { getSession: async () => null },
      handler: async (req) => {
        seen.push(req.url);
        return new Response("ok", { status: 201 });
      },
    });
    expect(seen).toEqual([`${SITE}/api/auth/get-session`]);
    expect(res.status).toBe(201);
    expect(await res.text()).toBe("ok");
  });
});
