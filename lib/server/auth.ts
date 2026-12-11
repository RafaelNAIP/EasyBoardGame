import "server-only";
import { Pool } from "@neondatabase/serverless";
import { betterAuth, type BetterAuthOptions } from "better-auth";
import { authConfigOf, getEnv, type AuthConfig } from "../env";
import { AUTH_DISABLED } from "./auth-messages";

/**
 * Phase C3 · login with Google and GitHub (Better Auth). The only file that imports Better Auth on
 * the server, as lib/llm/provider.ts is for the LLM SDKs. Tables: db/migrations/0004_auth.sql.
 */

/** Hides e-mails in a log line (Better Auth messages may name the user). */
function withoutEmails(text: string): string {
  return text.replace(/[^\s@<>"'()]+@[^\s@<>"'()]+/g, "[e-mail]");
}

/** Better Auth settings for this site. `database` is Neon's Pool in production, PGlite in tests. */
export function authOptions(cfg: AuthConfig, database: unknown): BetterAuthOptions {
  const secure = cfg.baseURL.startsWith("https://");
  return {
    baseURL: cfg.baseURL,
    secret: cfg.secret,
    database: database as BetterAuthOptions["database"],
    socialProviders: {
      google: { clientId: cfg.google.clientId, clientSecret: cfg.google.clientSecret },
      github: { clientId: cfg.github.clientId, clientSecret: cfg.github.clientSecret },
    },
    // Only the site itself may start a sign-in or sign-out (CSRF).
    trustedOrigins: [cfg.baseURL],
    // Phase C6 · "Excluir minha conta" (LGPD). The database cascades to sessions, linked accounts
    // and favorites. With no password, Better Auth requires a session younger than freshAge.
    user: { deleteUser: { enabled: true } },
    session: { freshAge: 60 * 60 * 24 },
    // We only need who the person is: provider tokens are kept, but encrypted.
    account: { encryptOAuthTokens: true },
    advanced: {
      // Better Auth turns the Origin/callback check off when NODE_ENV=test; pin it on everywhere.
      disableOriginCheck: false,
      useSecureCookies: secure,
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax", secure },
    },
    // The IP still feeds Better Auth's own rate limit, but no session row keeps it (or the browser).
    databaseHooks: {
      session: {
        create: {
          before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }),
        },
      },
    },
    telemetry: { enabled: false },
    // Only the message, without e-mails; never the extra arguments (they may carry tokens or users).
    logger: {
      level: "error",
      log: (level, message) => console.error(`[auth] ${level}: ${withoutEmails(message)}`),
    },
  };
}

/** The part of a Better Auth instance the site uses. */
export interface AuthHandler {
  handler(request: Request): Promise<Response>;
  api: {
    getSession(input: { headers: Headers }): Promise<{
      user: { id: string; name?: string | null; image?: string | null };
    } | null>;
  };
}

/** Reads who is signed in from the request's session cookie (null: none, tampered or expired). */
export function sessionUserId(auth: AuthHandler): (request: Request) => Promise<string | null> {
  return async (request) => {
    const session = await auth.api.getSession({ headers: request.headers });
    return session?.user.id ?? null;
  };
}


/** /api/auth/*: Better Auth when the login is on; 503 with a stable code when it is off. */
export async function handleAuth(request: Request, auth: AuthHandler | null): Promise<Response> {
  if (auth) return auth.handler(request);
  const locale = new URL(request.url).searchParams.get("locale") === "en" ? "en" : "pt-BR";
  return Response.json(
    { code: "auth_disabled", error: AUTH_DISABLED[locale] },
    { status: 503, headers: { "cache-control": "no-store" } },
  );
}

let cached: { auth: AuthHandler | null } | undefined;

/** The site's Better Auth instance, or null when the login is off (no AUTH_VARS set). */
export function getAuth(): AuthHandler | null {
  if (!cached) {
    const cfg = authConfigOf(getEnv());
    cached = { auth: cfg ? betterAuth(authOptions(cfg, new Pool({ connectionString: cfg.databaseUrl }))) : null };
  }
  return cached.auth;
}
