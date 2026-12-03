import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { ManualStore } from "../core/ports";

/** Attempt to access a path outside the manuals root folder. */
export class PathOutsideRootError extends Error {
  constructor(public readonly requested: string) {
    super(`Caminho fora da pasta de manuais: ${requested}`);
    this.name = "PathOutsideRootError";
  }
}

/**
 * ManualStore implementation on top of the filesystem (node:fs/promises).
 * Lives OUTSIDE lib/core because it depends on Node.
 */
export class FsManualStore implements ManualStore {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  /**
   * Visible directories of the root (each one is a candidate gameId).
   * Rejects with ENOENT if the root doesn't exist: a wrong config must not become an empty catalog.
   */
  async listGameDirs(): Promise<string[]> {
    const entries = await readdir(this.rootDir, { withFileTypes: true });
    return entries.filter((e) => e.isDirectory() && !e.name.startsWith(".")).map((e) => e.name);
  }

  async readFile(gameId: string, fileName: string): Promise<string> {
    return readFile(this.resolveInside(gameId, fileName), "utf8");
  }

  async exists(gameId: string, fileName: string): Promise<boolean> {
    try {
      return (await stat(this.resolveInside(gameId, fileName))).isFile();
    } catch {
      // Missing, no permission or outside the root: to the caller, it "doesn't exist".
      return false;
    }
  }

  /**
   * Resolves <root>/<gameId>/<fileName> and ensures the result stays STRICTLY
   * inside the root. Uses path.relative instead of startsWith so it doesn't accept
   * sibling folders with the same prefix (e.g. "manuais-evil").
   */
  private resolveInside(gameId: string, fileName: string): string {
    const target = path.resolve(this.rootDir, gameId, fileName);
    const rel = path.relative(this.rootDir, target);
    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
      throw new PathOutsideRootError(path.join(gameId, fileName));
    }
    return target;
  }
}
