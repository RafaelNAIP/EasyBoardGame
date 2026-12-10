/**
 * Phase C5 · the browser side of the login. Talks to Better Auth's own routes under /api/auth with
 * plain fetch, so Better Auth stays imported only on the server (lib/server/auth.ts).
 */

/** What the header needs to know. "off": login disabled or unreachable, so nothing is shown. */
export type Account =
  | { status: "off" }
  | { status: "signed-out" }
  | { status: "signed-in"; name: string; image: string | null };

export type Provider = "google" | "github";

/** The "Sua conta" page's view: the header's, plus the e-mail. */
export type Profile =
  | { status: "off" }
  | { status: "signed-out" }
  | { status: "signed-in"; name: string; email: string; image: string | null };

/** A failed account change. "session_expired": sign in again to delete the account. */
export class AccountError extends Error {
  constructor(readonly code: "session_expired" | "failed") {
    super(code);
    this.name = "AccountError";
  }
}

/** Window event that asks the header to open the sign-in choice (e.g. a star clicked signed out). */
export const SIGN_IN_REQUEST = "easyboardgame:sign-in";

export function requestSignIn(): void {
  window.dispatchEvent(new Event(SIGN_IN_REQUEST));
}

/** Window event sent after signing out, so the catalog drops the favorites it shows. */
export const SIGNED_OUT = "easyboardgame:signed-out";

export function announceSignedOut(): void {
  shared = undefined;
  window.dispatchEvent(new Event(SIGNED_OUT));
}

let shared: Promise<Account> | undefined;

/** Who is signed in, asked once per page and shared by the header and the catalog. */
export function sharedAccount(): Promise<Account> {
  shared ??= accountClient().load();
  return shared;
}

export interface AccountClient {
  load(): Promise<Account>;
  /** Starts the sign-in and returns the provider URL the browser must go to. */
  signIn(provider: Provider, callbackURL: string): Promise<string>;
  signOut(): Promise<void>;
  loadProfile(): Promise<Profile>;
  deleteAccount(): Promise<void>;
}

interface SessionBody {
  user?: { name?: unknown; email?: unknown; image?: unknown };
}

const JSON_POST = {
  method: "POST",
  headers: { "content-type": "application/json" },
  credentials: "same-origin",
} as const;

const text = (v: unknown) => (typeof v === "string" ? v : "");

export function accountClient(
  fetchFn: typeof fetch = (...a) => fetch(...a),
): AccountClient {
  async function loadProfile(): Promise<Profile> {
    try {
      const res = await fetchFn("/api/auth/get-session", {
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!res.ok) return { status: "off" };
      const user = ((await res.json()) as SessionBody | null)?.user;
      if (!user) return { status: "signed-out" };
      return {
        status: "signed-in",
        name: text(user.name),
        email: text(user.email),
        image: text(user.image) || null,
      };
    } catch {
      return { status: "off" };
    }
  }

  return {
    async load() {
      const p = await loadProfile();
      // Only what the header shows: never the e-mail.
      return p.status === "signed-in"
        ? { status: "signed-in", name: p.name, image: p.image }
        : p;
    },

    loadProfile,

    async signIn(provider, callbackURL) {
      const res = await fetchFn("/api/auth/sign-in/social", {
        ...JSON_POST,
        body: JSON.stringify({ provider, callbackURL }),
      });
      const body = res.ok ? ((await res.json()) as { url?: unknown }) : null;
      if (typeof body?.url !== "string")
        throw new Error(`sign-in failed (${res.status})`);
      return body.url;
    },

    async signOut() {
      const res = await fetchFn("/api/auth/sign-out", {
        ...JSON_POST,
        body: "{}",
      });
      if (!res.ok) throw new Error(`sign-out failed (${res.status})`);
    },

    async deleteAccount() {
      let res: Response;
      try {
        res = await fetchFn("/api/auth/delete-user", {
          ...JSON_POST,
          body: "{}",
        });
      } catch {
        throw new AccountError("failed");
      }
      if (res.ok) return;
      const body = (await res.json().catch(() => null)) as {
        code?: unknown;
      } | null;
      // Accounts have no password: Better Auth wants a recent sign-in to delete one.
      throw new AccountError(
        body?.code === "SESSION_EXPIRED" ? "session_expired" : "failed",
      );
    },
  };
}
