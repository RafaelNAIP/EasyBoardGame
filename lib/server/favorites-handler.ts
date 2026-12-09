import "server-only";
import { FavoritesLimitError, GameNotFoundError } from "../core/errors";
import { addFavorite, listFavorites, MAX_FAVORITES, removeFavorite } from "../core/favorites";
import type { FavoritesStore } from "../core/ports";
import { GameIdSchema } from "../core/schemas";
import type { GameId } from "../core/types";
import { friendlyErrors } from "../llm/friendly-errors";
import { AUTH_DISABLED } from "./auth-messages";

/** What /api/favoritos needs. null = login off. */
export interface FavoritesDeps {
  /** The signed-in user's id, or null without a valid session. */
  userId(request: Request): Promise<string | null>;
  store: FavoritesStore;
  /** Ids of the games in the catalog now. */
  catalog(): Promise<ReadonlySet<GameId>>;
  /** The site's own origin (BETTER_AUTH_URL): changes only from here. */
  siteOrigin: string;
  now(): Date;
}

type Locale = "pt-BR" | "en";

const MESSAGES = {
  "pt-BR": {
    notSignedIn: "Entre com Google ou GitHub para usar os favoritos.",
    forbiddenOrigin: "Pedido recusado: ele não veio do site.",
    tooManyFavorites: `Você chegou ao limite de ${MAX_FAVORITES} favoritos. Tire algum para guardar outro.`,
  },
  en: {
    notSignedIn: "Sign in with Google or GitHub to use favorites.",
    forbiddenOrigin: "Request refused: it did not come from the site.",
    tooManyFavorites: `You reached the limit of ${MAX_FAVORITES} favorites. Remove one to save another.`,
  },
} as const;

const NO_STORE = { "cache-control": "no-store" };

function error(status: number, code: string, message: string): Response {
  return Response.json({ code, error: message }, { status, headers: NO_STORE });
}

/**
 * /api/favoritos (GET: list) and /api/favoritos/<gameId> (PUT: save, DELETE: remove), Phase C4.
 * Order: login on → same-site Origin for changes (CSRF) → session → valid id → catalog.
 * Errors: `{ code, error }` like /api/chat, in the language of `?locale=`. Never cached.
 */
export async function handleFavorites(
  request: Request,
  deps: FavoritesDeps | null,
  gameId?: string,
): Promise<Response> {
  const locale: Locale = new URL(request.url).searchParams.get("locale") === "en" ? "en" : "pt-BR";
  const text = MESSAGES[locale];
  if (!deps) return error(503, "auth_disabled", AUTH_DISABLED[locale]);

  const changes = request.method !== "GET";
  if (changes && request.headers.get("origin") !== deps.siteOrigin) {
    return error(403, "forbidden_origin", text.forbiddenOrigin);
  }
  try {
    const userId = await deps.userId(request);
    if (!userId) return error(401, "not_signed_in", text.notSignedIn);

    if (!changes) {
      const favorites = await listFavorites(deps.store, userId, await deps.catalog());
      return Response.json({ favorites }, { headers: NO_STORE });
    }
    if (gameId === undefined || !GameIdSchema.safeParse(gameId).success) {
      return error(400, "invalid_request", friendlyErrors(locale).invalidRequest);
    }
    if (request.method === "DELETE") {
      await removeFavorite(deps.store, userId, gameId);
      return new Response(null, { status: 204, headers: NO_STORE });
    }
    const status = await addFavorite(deps.store, userId, gameId, await deps.catalog(), deps.now());
    return Response.json({ gameId, status }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof GameNotFoundError) return error(404, "game_not_found", friendlyErrors(locale).gameNotFound);
    if (err instanceof FavoritesLimitError) return error(409, "too_many_favorites", text.tooManyFavorites);
    // Only the error's name: the message may carry the database URL or the user.
    console.error("[api/favoritos] erro", err instanceof Error ? err.name : "desconhecido");
    return error(500, "internal_error", friendlyErrors(locale).internalError);
  }
}
