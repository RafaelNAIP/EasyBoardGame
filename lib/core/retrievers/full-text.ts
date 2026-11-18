import type { Retriever } from "../retriever";
import type { ContextChunk, GameId } from "../types";
import type { ManualStore } from "../ports";
import { MANUAL_FILES } from "../ports";
import { GameNotFoundError, ManualInvalidError } from "../errors";

/**
 * MVP: long-context. Devolve o manual INTEIRO (manuais/<gameId>/clean.md)
 * como um único ContextChunk, ignorando a pergunta.
 *
 * Por que é bom o bastante no MVP: manuais de board game cabem folgados na
 * janela de contexto, e com prompt caching o custo das perguntas seguintes
 * cai para o preço de cache read.
 */
export class FullTextRetriever implements Retriever {
  constructor(private readonly store: ManualStore) {}

  async getContext(_question: string, gameId: GameId): Promise<ContextChunk[]> {
    if (!(await this.store.exists(gameId, MANUAL_FILES.clean))) {
      throw new GameNotFoundError(gameId);
    }
    // Texto devolvido intacto: qualquer byte diferente entre requests quebra o prompt cache.
    const text = await this.store.readFile(gameId, MANUAL_FILES.clean);
    if (text.trim() === "") {
      throw new ManualInvalidError(gameId, `${MANUAL_FILES.clean} vazio`);
    }
    return [{ id: `${gameId}#full`, gameId, text, source: "Manual completo" }];
  }
}
