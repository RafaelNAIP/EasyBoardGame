/**
 * Portas (interfaces) que o domínio usa para falar com o mundo externo.
 * Implementações concretas ficam fora de lib/core (ver lib/infra/).
 * Isso mantém o core testável com fakes em memória.
 */

/** Acesso somente-leitura à pasta de manuais. */
export interface ManualStore {
  /** Lista os nomes das subpastas de manualsDir (cada uma = um gameId candidato). */
  listGameDirs(): Promise<string[]>;
  /** Lê um arquivo de texto em manuais/<gameId>/<fileName>. Rejeita se não existir. */
  readFile(gameId: string, fileName: string): Promise<string>;
  /** true se manuais/<gameId>/<fileName> existir. */
  exists(gameId: string, fileName: string): Promise<boolean>;
}

/** Nomes de arquivo convencionados dentro de manuais/<gameId>/. */
export const MANUAL_FILES = {
  meta: "meta.json",
  clean: "clean.md",
} as const;
