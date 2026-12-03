/**
 * Ports (interfaces) the domain uses to talk to the outside world.
 * Concrete implementations live outside lib/core (see lib/infra/).
 * This keeps the core testable with in-memory fakes.
 */

/** Read-only access to the manuals folder. */
export interface ManualStore {
  /** Lists the subfolder names of manualsDir (each one = a candidate gameId). */
  listGameDirs(): Promise<string[]>;
  /** Reads a text file at manuais/<gameId>/<fileName>. Rejects if it doesn't exist. */
  readFile(gameId: string, fileName: string): Promise<string>;
  /** true if manuais/<gameId>/<fileName> exists. */
  exists(gameId: string, fileName: string): Promise<boolean>;
}

/** Conventional file names inside manuais/<gameId>/. */
export const MANUAL_FILES = {
  meta: "meta.json",
  clean: "clean.md",
} as const;
