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

/** Names a counter without its limit: enough to read the current use. Phase G. */
export interface UsageCounterRef {
  /** Domain of the subject ("person", "ip", "site"...): the same text in two domains never shares a key. */
  scope: string;
  /** Who it counts (a person id, an IP...), or null for a counter of the whole scope. Stored only as a keyed hash. */
  subject: string | null;
  /** Period label, for example "d:2026-12-19". A new label is a new counter starting at zero. */
  period: string;
}

/** One counter a reservation must add to. */
export interface UsageCounter extends UsageCounterRef {
  /** When the period ends (the counter renews). Counters that ended over 35 days ago are deleted. */
  periodEnd: Date;
  /** Largest value the counter may reach. */
  limit: number;
  /** How much this reservation adds (non-negative integer). */
  amount: number;
  /** true = money in micro-dollars: `settle` swaps the reserved amount for the real cost. */
  money: boolean;
}

export type UsageReserveResult =
  /** Everything was added. `used` is each counter's use after the reservation, in the order sent. */
  | { ok: true; reservationId: string; used: number[] }
  /** Nothing was added: the counter at this index (the first that would pass its limit) blocked. */
  | { ok: false; blockedIndex: number };

/**
 * Generic usage counters with all-or-nothing reservations (free tier, Phase G). It knows nothing
 * about the product's limits: lib/core/free-tier.ts decides which counters to send. A reservation
 * that is never closed keeps counting (the safe side).
 */
export interface UsageStore {
  /** Adds `amount` to every counter, or to none if any would pass its limit. The counters must be unique. */
  reserve(counters: UsageCounter[]): Promise<UsageReserveResult>;
  /**
   * Swaps the reserved amount of the money counters for the real cost (micro-dollars).
   * Idempotent: true the first time, false (nothing changes) when the reservation was already settled or released.
   */
  settle(reservationId: string, actualMicros: number): Promise<boolean>;
  /**
   * Undoes the whole reservation, the person's question included (provider error before any answer).
   * Idempotent like `settle`; a reservation is closed by only one of the two.
   */
  release(reservationId: string): Promise<boolean>;
  /** Current use of each counter, in the order sent (0 for one never counted). */
  read(counters: UsageCounterRef[]): Promise<number[]>;
}
