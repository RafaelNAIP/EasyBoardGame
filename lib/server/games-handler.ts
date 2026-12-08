import "server-only";
import { listGames } from "../core/catalog";
import type { ManualStore } from "../core/ports";
import type { GameMeta } from "../core/types";

/** Fields of meta.json the app may see (Phase D). A closed list: a new field stays private. */
const PUBLIC_FIELDS = [
  "id",
  "name",
  "manualVersion",
  "language",
  "description",
  "minPlayers",
  "maxPlayers",
  "playTimeMinutes",
  "publisher",
  "license",
] as const satisfies readonly (keyof GameMeta)[];

export type PublicGame = Pick<GameMeta, (typeof PUBLIC_FIELDS)[number]>;

function publicGame(game: GameMeta): PublicGame {
  const out: Record<string, unknown> = {};
  for (const field of PUBLIC_FIELDS) {
    if (game[field] !== undefined) out[field] = game[field];
  }
  return out as PublicGame;
}

/**
 * GET /api/jogos logic (Phase D, Android app): the catalog as JSON, in the site's order. Never the
 * manual. The catalog only changes on deploy, so a short public cache is safe.
 */
export async function handleGames(store: ManualStore): Promise<Response> {
  try {
    const games = await listGames(store);
    return Response.json(
      { games: games.map(publicGame) },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=300" } },
    );
  } catch (err) {
    console.error("[api/jogos] erro", err instanceof Error ? err.name : "desconhecido");
    return Response.json({ error: "Erro interno" }, { status: 500 });
  }
}
