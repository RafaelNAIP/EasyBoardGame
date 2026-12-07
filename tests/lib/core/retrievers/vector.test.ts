import { describe, expect, it, vi } from "vitest";
import { VectorRetriever } from "@/lib/core/retrievers/vector";
import { ManualInvalidError } from "@/lib/core/errors";
import type { ChunkIndex, Embedder } from "@/lib/core/ports";
import type { ContextChunk } from "@/lib/core/types";

// Phase R: RAG retriever. The question becomes an embedding, the index returns the closest chunks,
// and the pinned chunks (the symbol glossary) ALWAYS go along, without taking a search slot.
// (These replace the v2 it.todo placeholders that were here.)

const chunk = (id: string, score?: number): ContextChunk => ({
  id: `azul#${id}`,
  gameId: "azul",
  text: `texto ${id}`,
  source: `seção ${id}`,
  ...(score === undefined ? {} : { score }),
});
const GLOSSARIO = chunk("0");

function fakes(hits: ContextChunk[], pinned: ContextChunk[] = [GLOSSARIO]) {
  const embedder: Embedder = { embed: vi.fn(async (texts: string[]) => texts.map(() => [0.1, 0.2])) };
  const index: ChunkIndex = {
    search: vi.fn(async (_g: string, _q: { text: string; embedding: number[] }, topK: number) => hits.slice(0, topK)),
    pinned: vi.fn(async () => pinned),
  };
  return { embedder, index };
}

describe("VectorRetriever", () => {
  it("transforma a pergunta em embedding e busca no jogo certo com o texto e o vetor", async () => {
    const { embedder, index } = fakes([chunk("2", 0.9)]);
    await new VectorRetriever({ embedder, index, topK: 4 }).getContext("Quantas cartas compro?", "azul");
    expect(embedder.embed).toHaveBeenCalledWith(["Quantas cartas compro?"]);
    expect(index.search).toHaveBeenCalledWith("azul", { text: "Quantas cartas compro?", embedding: [0.1, 0.2] }, 4);
  });

  it("glossário primeiro, depois os trechos da busca na ordem do score", async () => {
    const { embedder, index } = fakes([chunk("2", 0.9), chunk("5", 0.4)]);
    const got = await new VectorRetriever({ embedder, index, topK: 4 }).getContext("q", "azul");
    expect(got.map((c) => c.id)).toEqual(["azul#0", "azul#2", "azul#5"]);
  });

  it("no máximo topK trechos da busca (o glossário não conta)", async () => {
    const { embedder, index } = fakes([chunk("1", 0.9), chunk("2", 0.8), chunk("3", 0.7)]);
    const got = await new VectorRetriever({ embedder, index, topK: 2 }).getContext("q", "azul");
    expect(got.map((c) => c.id)).toEqual(["azul#0", "azul#1", "azul#2"]);
  });

  it("trecho que também é fixo não aparece duas vezes", async () => {
    const { embedder, index } = fakes([chunk("0", 0.9), chunk("2", 0.5)]);
    const got = await new VectorRetriever({ embedder, index, topK: 4 }).getContext("q", "azul");
    expect(got.map((c) => c.id)).toEqual(["azul#0", "azul#2"]);
  });

  it("pergunta vazia: só os trechos fixos, sem gastar embedding", async () => {
    const { embedder, index } = fakes([chunk("2", 0.9)]);
    const got = await new VectorRetriever({ embedder, index, topK: 4 }).getContext("   ", "azul");
    expect(got.map((c) => c.id)).toEqual(["azul#0"]);
    expect(embedder.embed).not.toHaveBeenCalled();
  });

  it("jogo que não foi indexado (nada fixo, nada na busca) → ManualInvalidError", async () => {
    const { embedder, index } = fakes([], []);
    await expect(new VectorRetriever({ embedder, index, topK: 4 }).getContext("q", "azul")).rejects.toThrow(
      ManualInvalidError,
    );
  });

  it("não é estável por jogo: os trechos mudam a cada pergunta (o cache vai no system prompt)", () => {
    const { embedder, index } = fakes([]);
    expect(new VectorRetriever({ embedder, index, topK: 4 }).stablePerGame).toBe(false);
  });
});
