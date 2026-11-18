import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import type { ManualStore } from "../core/ports";

/** Tentativa de acessar um caminho fora da pasta raiz dos manuais. */
export class PathOutsideRootError extends Error {
  constructor(public readonly requested: string) {
    super(`Caminho fora da pasta de manuais: ${requested}`);
    this.name = "PathOutsideRootError";
  }
}

/**
 * Implementação de ManualStore sobre o filesystem (node:fs/promises).
 * Fica FORA de lib/core porque depende de Node.
 */
export class FsManualStore implements ManualStore {
  private readonly rootDir: string;

  constructor(rootDir: string) {
    this.rootDir = path.resolve(rootDir);
  }

  /**
   * Diretórios visíveis da raiz (cada um é um gameId candidato).
   * Rejeita com ENOENT se a raiz não existir: config errada não pode virar catálogo vazio.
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
      // Inexistente, sem permissão ou fora da raiz: para quem pergunta, "não existe".
      return false;
    }
  }

  /**
   * Resolve <root>/<gameId>/<fileName> e garante que o resultado fica ESTRITAMENTE
   * dentro da raiz. Usa path.relative em vez de startsWith para não aceitar
   * pastas irmãs com o mesmo prefixo (ex.: "manuais-evil").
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
