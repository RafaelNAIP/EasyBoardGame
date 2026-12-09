/**
 * Ports (interfaces) the domain uses to talk to the outside world.
 * Concrete implementations live outside lib/core (see lib/infra/).
 * This keeps the core testable with in-memory fakes.
 */
import type { ContextChunk, GameId } from "./types";

/** Read-only access to the manuals folder. */
export interface ManualStore {
  /** Lists the subfolder names of manualsDir (each one = a candidate gameId). */
  listGameDirs(): Promise<string[]>;
  /** Reads a text file at manuais/<gameId>/<fileName>. Rejects if it doesn't exist. */
  readFile(gameId: string, fileName: string): Promise<string>;
  /** true if manuais/<gameId>/<fileName> exists. */
  exists(gameId: string, fileName: string): Promise<boolean>;
}

/** Turns texts into embedding vectors (one per text, same order). Phase R. */
export interface Embedder {
  embed(texts: string[]): Promise<number[][]>;
}

/** A search query: the raw text (exact words) and its embedding (meaning). */
export interface ChunkQuery {
  text: string;
  embedding: number[];
}

/** Index of manual chunks (Postgres + pgvector in production). Phase R. */
export interface ChunkIndex {
  /** The up-to-topK chunks of `gameId` closest to the query, best first, score in 0..1. Never pinned ones. */
  search(gameId: GameId, query: ChunkQuery, topK: number): Promise<ContextChunk[]>;
  /** Chunks always sent with any question (the symbol glossary), in manual order. */
  pinned(gameId: GameId): Promise<ContextChunk[]>;
}

/** Conventional file names inside manuais/<gameId>/. */
export const MANUAL_FILES = {
  meta: "meta.json",
  clean: "clean.md",
} as const;

/** Result of counting one request against a limit. */
export interface RateLimitResult {
  allowed: boolean;
  /** Seconds until the current window ends (0 when allowed). */
  retryAfterSeconds: number;
}

/** Counts requests per key (the client IP) in a time window. Phase R: embeddings cost the server. */
export interface RateLimiter {
  hit(key: string): Promise<RateLimitResult>;
}

/** One saved favorite: which game and when it was saved. Phase C. */
export interface FavoriteEntry {
  gameId: GameId;
  createdAt: Date;
}

/** Favorites per signed-in user (Postgres in production). The rules live in lib/core/favorites.ts. */
export interface FavoritesStore {
  /** Every saved favorite of the user, in any order. */
  list(userId: string): Promise<FavoriteEntry[]>;
  /** Saves the pair; saving it again keeps the first createdAt (no duplicate). */
  add(userId: string, gameId: GameId, createdAt: Date): Promise<void>;
  /** Deletes the pair; deleting what is not there is not an error. */
  remove(userId: string, gameId: GameId): Promise<void>;
}
