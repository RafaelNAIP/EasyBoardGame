import type { FavoriteEntry, FavoritesStore } from "../core/ports";
import type { GameId } from "../core/types";
import type { SqlClient } from "./db/sql";

/** Favorites in Postgres (table `favorites`, db/migrations/0003_favorites.sql). */
export class PgFavoritesStore implements FavoritesStore {
  constructor(private readonly sql: SqlClient) {}

  async list(userId: string): Promise<FavoriteEntry[]> {
    const rows = await this.sql.query<{ game_id: string; created_at: Date | string }>(
      `select game_id, created_at from favorites where user_id = $1`,
      [userId],
    );
    // Neon's HTTP driver may return timestamps as strings; PGlite returns Date.
    return rows.map((r) => ({ gameId: r.game_id, createdAt: new Date(r.created_at) }));
  }

  async add(userId: string, gameId: GameId, createdAt: Date): Promise<void> {
    await this.sql.query(
      `insert into favorites (user_id, game_id, created_at) values ($1, $2, $3::timestamptz)
       on conflict (user_id, game_id) do nothing`,
      [userId, gameId, createdAt.toISOString()],
    );
  }

  async remove(userId: string, gameId: GameId): Promise<void> {
    await this.sql.query(`delete from favorites where user_id = $1 and game_id = $2`, [userId, gameId]);
  }
}
