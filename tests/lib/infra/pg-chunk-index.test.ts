import { beforeAll, describe, expect, it, vi } from "vitest";
import { PgChunkIndex } from "@/lib/infra/pg-chunk-index";
import type { SqlClient } from "@/lib/infra/db/sql";
import { axis, insertGame, migratedPostgres } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase R: hybrid search in Postgres. Meaning (pgvector, cosine) and exact words (full-text)
// are merged with Reciprocal Rank Fusion. Real Postgres in memory (PGlite), no network.

let sql: SqlClient;
let index: PgChunkIndex;

beforeAll(async () => {
  ({ sql } = await migratedPostgres());
  index = new PgChunkIndex(sql);
  await insertGame(sql, "azul", [
    { ord: 0, section: "Glossário de símbolos", text: "[PV] estrela verde: ponto de vitória", embedding: axis(9), pinned: true },
    { ord: 1, section: "1. Objetivo (p. 2)", page: 2, text: "Vence quem tiver mais pontos.", embedding: axis(0) },
    { ord: 2, section: "3. Turno (p. 3)", page: 3, text: "Na ação Comprar, pegue 2 cartas.", embedding: axis(1) },
    { ord: 3, section: "4. Fim de jogo (p. 4)", page: 4, text: "Empate: vence quem tiver mais moeda.", embedding: axis(2) },
    { ord: 4, section: "5. Variantes (p. 5)", page: 5, text: "Partida curta com 3 rodadas.", embedding: axis(3) },
  ]);
  await insertGame(sql, "outro", [
    { ord: 1, section: "1. Regras (p. 1)", page: 1, text: "Comprar cartas de outro jogo, moeda.", embedding: axis(1) },
  ]);
});

describe("PgChunkIndex.search", () => {
  it("o mais próximo no sentido vem primeiro, com id, jogo, seção e texto", async () => {
    const hits = await index.search("azul", { text: "xyzw", embedding: axis(1) }, 2);
    expect(hits[0]).toEqual({
      id: "azul#2",
      gameId: "azul",
      source: "3. Turno (p. 3)",
      text: "Na ação Comprar, pegue 2 cartas.",
      score: expect.any(Number),
    });
  });

  it("palavra exata puxa o trecho mesmo longe no sentido (busca híbrida)", async () => {
    // Meaning points at "1. Objetivo"; the word "moeda" only exists in "4. Fim de jogo".
    const hits = await index.search("azul", { text: "moeda", embedding: axis(0) }, 1);
    expect(hits.map((h) => h.id)).toEqual(["azul#3"]);
  });

  it("pergunta em linguagem natural: basta uma palavra importante bater (não precisa de todas)", async () => {
    // Found against Neon on 2026-12-07: with AND semantics no chunk had every word of a real
    // question, so the keyword half never contributed. "moeda" alone must still pull chunk 3.
    const hits = await index.search("azul", { text: "Como se resolve o empate usando moeda?", embedding: axis(0) }, 1);
    expect(hits.map((h) => h.id)).toEqual(["azul#3"]);
  });

  it("palavras curtas e comuns (com, de, a) não puxam trecho pela palavra", async () => {
    // "com" only exists in chunk 4; the meaning points at chunk 1. Short words are ignored, so
    // the keyword half adds nothing and the meaning wins.
    const hits = await index.search("azul", { text: "com", embedding: axis(0) }, 1);
    expect(hits.map((h) => h.id)).toEqual(["azul#1"]);
  });

  it("nunca mistura jogos", async () => {
    const hits = await index.search("azul", { text: "comprar cartas outro jogo moeda", embedding: axis(1) }, 10);
    expect(hits.every((h) => h.gameId === "azul")).toBe(true);
    expect(hits.map((h) => h.id)).not.toContain("outro#1");
  });

  it("respeita o topK, com score entre 0 e 1 em ordem decrescente", async () => {
    const hits = await index.search("azul", { text: "cartas", embedding: axis(1) }, 3);
    expect(hits).toHaveLength(3);
    const scores = hits.map((h) => h.score!);
    expect(scores.every((s) => s > 0 && s <= 1)).toBe(true);
    expect([...scores].sort((a, b) => b - a)).toEqual(scores);
  });

  it("o trecho fixo (glossário) não ocupa vaga na busca", async () => {
    const hits = await index.search("azul", { text: "estrela verde ponto", embedding: axis(9) }, 10);
    expect(hits.map((h) => h.id)).not.toContain("azul#0");
  });

  it("texto com símbolos da sintaxe de busca não quebra a consulta", async () => {
    const hits = await index.search("azul", { text: "a:* & | ! ( ' \" moeda", embedding: axis(2) }, 1);
    expect(hits.map((h) => h.id)).toEqual(["azul#3"]);
  });

  it("jogo sem trechos → []", async () => {
    expect(await index.search("fantasma", { text: "x", embedding: axis(0) }, 5)).toEqual([]);
  });
});

describe("PgChunkIndex.pinned", () => {
  it("devolve os trechos fixos do jogo, em ordem, sem score", async () => {
    expect(await index.pinned("azul")).toEqual([
      { id: "azul#0", gameId: "azul", source: "Glossário de símbolos", text: "[PV] estrela verde: ponto de vitória" },
    ]);
    expect(await index.pinned("outro")).toEqual([]);
  });
});
