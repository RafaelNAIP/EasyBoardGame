import { FavoritesLimitError, GameNotFoundError } from "./errors";
import type { FavoritesStore } from "./ports";
import type { GameId } from "./types";

/** Most favorites one person can keep (games still in the catalog). */
export const MAX_FAVORITES = 100;

/** Result of a save: "already" when the game was a favorite before (nothing changed). */
export type AddFavoriteResult = "added" | "already";

/**
 * The user's favorite game ids, newest first (ties by id, so the order is stable).
 * A game that left the catalog is hidden, not deleted: it comes back if the game returns.
 */
export async function listFavorites(
  store: FavoritesStore,
  userId: string,
  catalog: ReadonlySet<GameId>,
): Promise<GameId[]> {
  const entries = await store.list(userId);
  return entries
    .filter((e) => catalog.has(e.gameId))
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.gameId < b.gameId ? -1 : 1))
    .map((e) => e.gameId);
}

/**
 * Saves a catalog game as a favorite. Saving one that is already there changes nothing (keeps its
 * place in the list), even at the limit. Only games still in the catalog count toward the limit.
 */
export async function addFavorite(
  store: FavoritesStore,
  userId: string,
  gameId: GameId,
  catalog: ReadonlySet<GameId>,
  now: Date,
): Promise<AddFavoriteResult> {
  if (!catalog.has(gameId)) throw new GameNotFoundError(gameId);
  const entries = await store.list(userId);
  if (entries.some((e) => e.gameId === gameId)) return "already";
  const counted = entries.filter((e) => catalog.has(e.gameId)).length;
  if (counted >= MAX_FAVORITES) throw new FavoritesLimitError(MAX_FAVORITES);
  await store.add(userId, gameId, now);
  return "added";
}

/** Removes a favorite. Removing one that is not there, or a game that left the catalog, is fine. */
export async function removeFavorite(store: FavoritesStore, userId: string, gameId: GameId): Promise<void> {
  await store.remove(userId, gameId);
}
