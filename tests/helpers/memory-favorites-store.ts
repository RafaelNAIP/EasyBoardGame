import type { FavoriteEntry, FavoritesStore } from "@/lib/core/ports";
import type { GameId } from "@/lib/core/types";

/** In-memory FavoritesStore fake for core tests. Same contract as the Postgres one (Phase C2). */
export class MemoryFavoritesStore implements FavoritesStore {
  private readonly rows = new Map<string, Map<GameId, Date>>();

  async list(userId: string): Promise<FavoriteEntry[]> {
    return [...(this.rows.get(userId) ?? new Map<GameId, Date>())].map(([gameId, createdAt]) => ({
      gameId,
      createdAt,
    }));
  }

  async add(userId: string, gameId: GameId, createdAt: Date): Promise<void> {
    const games = this.rows.get(userId) ?? new Map<GameId, Date>();
    if (!games.has(gameId)) games.set(gameId, createdAt);
    this.rows.set(userId, games);
  }

  async remove(userId: string, gameId: GameId): Promise<void> {
    this.rows.get(userId)?.delete(gameId);
  }
}
