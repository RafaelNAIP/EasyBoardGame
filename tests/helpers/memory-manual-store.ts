import type { ManualStore } from "@/lib/core/ports";

/**
 * Fake em memória de ManualStore para testes do core (sem tocar no disco).
 * Uso: new MemoryManualStore({ "jogo-a": { "meta.json": "{...}", "clean.md": "# ..." } })
 */
export class MemoryManualStore implements ManualStore {
  constructor(private readonly files: Record<string, Record<string, string>>) {}

  async listGameDirs(): Promise<string[]> {
    return Object.keys(this.files);
  }

  async readFile(gameId: string, fileName: string): Promise<string> {
    const content = this.files[gameId]?.[fileName];
    if (content === undefined) throw new Error(`ENOENT: ${gameId}/${fileName}`);
    return content;
  }

  async exists(gameId: string, fileName: string): Promise<boolean> {
    return this.files[gameId]?.[fileName] !== undefined;
  }
}
