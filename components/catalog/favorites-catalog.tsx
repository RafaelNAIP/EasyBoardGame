"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { GameMeta } from "@/lib/core/types";
import {
  requestSignIn,
  sharedAccount,
  SIGNED_OUT,
  type Account,
} from "@/lib/ui/account-client";
import {
  favoritesClient,
  FavoritesError,
  type FavoritesClient,
} from "@/lib/ui/favorites-client";
import { GameGrid } from "./game-grid";

export interface FavoritesCatalogProps {
  games: GameMeta[];
  /** The /api/favoritos calls (a fake in stories and tests). */
  client?: FavoritesClient;
  /** Star clicked while signed out; by default opens the header's sign-in choice. */
  onSignInRequest?: () => void;
  /** Login on in the server (auth variables set). Off: no requests at all. */
  loginEnabled: boolean;
  /** Who is signed in (shared with the header). */
  account?: () => Promise<Account>;
  /** Favorites read by the server with the page: shown at once, with no request. */
  initial?: { status: "signed-out" } | { status: "ok"; ids: string[] };
}

type State =
  | { status: "loading" | "off" | "error" }
  | { status: "signed-out" }
  | { status: "ok"; ids: string[] };

/**
 * Phase C5 · the catalog with stars and "Seus favoritos" on top. The favorites come with the page
 * when the server could read them; otherwise they load here, in the browser, and a failure never
 * hides the catalog. Stars update at once
 * and roll back if the API fails.
 */
export function FavoritesCatalog({
  games,
  client,
  onSignInRequest = requestSignIn,
  loginEnabled,
  account = sharedAccount,
  initial,
}: FavoritesCatalogProps) {
  const t = useTranslations("catalog");
  const locale = useLocale();
  const api = useMemo(
    () => client ?? favoritesClient(locale),
    [client, locale],
  );
  const [state, setState] = useState<State>(
    initial ?? { status: loginEnabled ? "loading" : "off" },
  );
  const [error, setError] = useState<string>();
  // Games with a request in flight: a second click waits for the first to finish.
  const pending = useRef(new Set<string>());

  // Login off: no request at all. Signed out: the favorites are never asked for (each 401 would
  // log an error in the browser console on every visit).
  const fromServer = initial !== undefined;
  useEffect(() => {
    if (!loginEnabled) return;
    let alive = true;
    if (!fromServer) void (async () => {
      const who = await account();
      if (!alive) return;
      if (who.status !== "signed-in") return setState({ status: who.status });
      const load = await api.list();
      if (alive) setState(load);
    })();
    const onSignedOut = () => setState({ status: "signed-out" });
    window.addEventListener(SIGNED_OUT, onSignedOut);
    return () => {
      alive = false;
      window.removeEventListener(SIGNED_OUT, onSignedOut);
    };
  }, [api, account, loginEnabled, fromServer]);

  const ids = state.status === "ok" ? state.ids : [];
  const favoriteSet = new Set(ids);

  async function toggle(gameId: string) {
    if (state.status === "signed-out") return onSignInRequest();
    if (state.status !== "ok" || pending.current.has(gameId)) return;
    const was = state.ids;
    const adding = !was.includes(gameId);
    pending.current.add(gameId);
    setError(undefined);
    setState({
      status: "ok",
      ids: adding ? [gameId, ...was] : was.filter((id) => id !== gameId),
    });
    try {
      await (adding ? api.add(gameId) : api.remove(gameId));
    } catch (err) {
      // Roll back only this game, keeping any other change made meanwhile.
      setState((s) =>
        s.status !== "ok"
          ? s
          : {
              status: "ok",
              ids: adding
                ? s.ids.filter((id) => id !== gameId)
                : was.filter((id) => id === gameId || s.ids.includes(id)),
            },
      );
      setError(
        err instanceof FavoritesError && err.message
          ? err.message
          : t("favoriteError"),
      );
    } finally {
      pending.current.delete(gameId);
    }
  }

  const withStars = state.status === "ok" || state.status === "signed-out";
  const favoriteOf = withStars
    ? (g: GameMeta) => ({
        pressed: favoriteSet.has(g.id),
        onToggle: () => void toggle(g.id),
      })
    : undefined;
  const byId = new Map(games.map((g) => [g.id, g]));
  const favoriteGames = ids.flatMap((id) => byId.get(id) ?? []);

  return (
    <div className="space-y-10">
      {state.status === "error" && (
        <p
          role="status"
          className="rounded-xl bg-muted p-4 text-sm text-muted-foreground"
        >
          {t("favoritesLoadError")}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl bg-card p-4 text-sm text-destructive shadow-piece"
        >
          {error}
        </p>
      )}
      {favoriteGames.length > 0 ? (
        <>
          <section aria-labelledby="favorites-title" className="space-y-4">
            <h2 id="favorites-title" className="text-xl font-extrabold">
              {t("favoritesTitle")}
            </h2>
            <GameGrid
              games={favoriteGames}
              label={t("favoritesTitle")}
              titleAs="h3"
              favoriteOf={favoriteOf}
            />
          </section>
          <section aria-labelledby="all-games-title" className="space-y-4">
            <h2 id="all-games-title" className="text-xl font-extrabold">
              {t("allGamesTitle")}
            </h2>
            <GameGrid games={games} titleAs="h3" favoriteOf={favoriteOf} />
          </section>
        </>
      ) : (
        <GameGrid games={games} favoriteOf={favoriteOf} />
      )}
    </div>
  );
}
