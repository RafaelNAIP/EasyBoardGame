import { describe, expect, it } from "vitest";
import { MockEmbeddingModelV2 } from "ai/test";
import { EMBEDDING_MODEL, EMBEDDING_DIMENSIONS, aiSdkEmbedder } from "@/lib/llm/embeddings";

// Phase R: the server's embedder (OpenAI text-embedding-3-small, decided on 2026-12-07). Only the
// model's name and size are fixed here; the ingestion (Phase Py) must use the same ones.

function model(dims = EMBEDDING_DIMENSIONS) {
  return new MockEmbeddingModelV2<string>({
    maxEmbeddingsPerCall: 100,
    doEmbed: async ({ values }) => ({ embeddings: values.map((_, i) => new Array(dims).fill(i + 1)) }),
  });
}

describe("aiSdkEmbedder", () => {
  it("modelo e tamanho decididos", () => {
    expect(EMBEDDING_MODEL).toBe("text-embedding-3-small");
    expect(EMBEDDING_DIMENSIONS).toBe(1536);
  });

  it("devolve um vetor por texto, na mesma ordem", async () => {
    const m = model();
    const out = await aiSdkEmbedder(m).embed(["a", "b"]);
    expect(out.map((v) => v[0])).toEqual([1, 2]);
    expect(m.doEmbedCalls[0]!.values).toEqual(["a", "b"]);
  });

  it("lista vazia → [] sem chamar o provedor", async () => {
    const m = model();
    expect(await aiSdkEmbedder(m).embed([])).toEqual([]);
    expect(m.doEmbedCalls).toHaveLength(0);
  });

  it("vetor de tamanho diferente de 1536 é erro (modelo trocado sem refazer a ingestão)", async () => {
    await expect(aiSdkEmbedder(model(768)).embed(["a"])).rejects.toThrow(/1536/);
  });
});
