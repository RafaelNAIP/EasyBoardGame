import type { Retriever } from "../retriever";
import type { ContextChunk, GameId } from "../types";
import { NotImplementedError } from "../errors";

/**
 * v2 (RAG) — STUB. Não implementar no MVP.
 *
 * Portas que o RAG vai precisar (definir quando chegar a hora):
 *   - Embedder:    embed(texts: string[]): Promise<number[][]>
 *   - VectorIndex: query(gameId, vector, topK): Promise<ContextChunk[]>
 * Ambas entram pelo construtor, mantendo este arquivo livre de SDKs.
 */
export interface VectorRetrieverDeps {
  // TODO: embedder: Embedder;
  // TODO: index: VectorIndex;
  topK: number;
}

export class VectorRetriever implements Retriever {
  constructor(private readonly deps: VectorRetrieverDeps) {}

  async getContext(question: string, gameId: GameId): Promise<ContextChunk[]> {
    // TODO: indexação offline (script scripts/index-manuals.ts):
    //       - quebrar clean.md por cabeçalho Markdown (## / ###), preservando
    //         o rótulo da seção em ContextChunk.source para citação;
    //       - chunks de ~500–1000 tokens com overlap pequeno;
    //       - gerar embeddings e gravar no índice, particionado por gameId.
    // TODO: em runtime:
    //       - embed(question) → query(gameId, vetor, deps.topK);
    //       - ordenar por score desc e devolver;
    //       - se nenhum chunk passar de um score mínimo, devolver [] — o prompt
    //         já instrui o modelo a responder "Não encontrei isso no manual".
    // TODO: considerar reescrever a pergunta com o histórico (perguntas de
    //       follow-up tipo "e se for no meu turno?").
    void this.deps;
    void question;
    throw new NotImplementedError(`VectorRetriever.getContext(${gameId})`);
  }
}
