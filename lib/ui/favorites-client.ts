/**
 * Phase C5 · the browser side of /api/favoritos (C4). The catalog page stays static; only the
 * favorites come from the API, after the page loads.
 */

/** "off": login disabled (no stars). "error": could not load (the catalog still shows). */
export type FavoritesLoad =
  | { status: "off" }
  | { status: "signed-out" }
  | { status: "ok"; ids: string[] }
  | { status: "error" };

/** A failed change. `code` is the API's (e.g. too_many_favorites) or "network"; `message` is the API's text. */
export class FavoritesError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "FavoritesError";
  }
}

export interface FavoritesClient {
  list(): Promise<FavoritesLoad>;
  add(gameId: string): Promise<void>;
  remove(gameId: string): Promise<void>;
}

export function favoritesClient(
  locale: string,
  fetchFn: typeof fetch = (...a) => fetch(...a),
): FavoritesClient {
  const query = `?locale=${encodeURIComponent(locale)}`;

  async function change(
    method: "PUT" | "DELETE",
    gameId: string,
  ): Promise<void> {
    let res: Response;
    try {
      res = await fetchFn(
        `/api/favoritos/${encodeURIComponent(gameId)}${query}`,
        {
          method,
          credentials: "same-origin",
          cache: "no-store",
        },
      );
    } catch {
      throw new FavoritesError("network", "");
    }
    if (res.ok) return;
    const body = (await res.json().catch(() => null)) as {
      code?: unknown;
      error?: unknown;
    } | null;
    throw new FavoritesError(
      typeof body?.code === "string" ? body.code : `http_${res.status}`,
      typeof body?.error === "string" ? body.error : "",
    );
  }

  return {
    async list() {
      try {
        const res = await fetchFn(`/api/favoritos${query}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        if (res.status === 503) return { status: "off" };
        if (res.status === 401) return { status: "signed-out" };
        if (!res.ok) return { status: "error" };
        const body = (await res.json()) as { favorites?: unknown };
        const ids = Array.isArray(body.favorites)
          ? body.favorites.filter((x): x is string => typeof x === "string")
          : [];
        return { status: "ok", ids };
      } catch {
        return { status: "error" };
      }
    },
    add: (gameId) => change("PUT", gameId),
    remove: (gameId) => change("DELETE", gameId),
  };
}
