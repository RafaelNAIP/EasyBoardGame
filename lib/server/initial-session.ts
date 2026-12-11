import "server-only";
import { listFavorites } from "../core/favorites";
import type { FavoritesStore } from "../core/ports";
import type { GameId } from "../core/types";
import type { Account } from "../ui/account-client";

/** What the catalog page needs to read the session on the server. null = login off. */
export interface InitialSessionDeps {
  /** Better Auth's getSession for the request's headers (null: no valid session). */
  session(headers: Headers): Promise<{
    user: { id: string; name?: string | null; image?: string | null };
  } | null>;
  store: FavoritesStore;
}

/** The catalog's favorites state as the browser would load it. */
export type InitialFavorites = { status: "signed-out" } | { status: "ok"; ids: GameId[] };

/** Sent with the page. `favorites` missing: the browser loads them as before. */
export interface InitialSession {
  account: Account;
  favorites?: InitialFavorites;
}

const errorName = (err: unknown) => (err instanceof Error ? err.name : "desconhecido");

/**
 * Reads who is signed in and their favorites before the catalog page is sent, so the header and
 * "Seus favoritos" arrive with it. Any failure falls back to the browser loading them (undefined
 * or no `favorites`); the log carries only the error's name (the message may hold the DB URL).
 */
export async function loadInitialSession(
  headers: Headers,
  deps: InitialSessionDeps | null,
  catalog: ReadonlySet<GameId>,
): Promise<InitialSession | undefined> {
  if (!deps) return undefined;
  let session: Awaited<ReturnType<InitialSessionDeps["session"]>>;
  try {
    session = await deps.session(headers);
  } catch (err) {
    console.error("[catalogo] sessão inicial falhou", errorName(err));
    return undefined;
  }
  if (!session) return { account: { status: "signed-out" }, favorites: { status: "signed-out" } };

  // Only what the header shows: never the e-mail.
  const account: Account = {
    status: "signed-in",
    name: session.user.name ?? "",
    image: session.user.image || null,
  };
  try {
    return { account, favorites: { status: "ok", ids: await listFavorites(deps.store, session.user.id, catalog) } };
  } catch (err) {
    console.error("[catalogo] favoritos iniciais falharam", errorName(err));
    return { account };
  }
}
