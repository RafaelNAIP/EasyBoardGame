import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { PgChunkIndex } from "@/lib/infra/pg-chunk-index";
import { formatManualBlock } from "@/lib/core/context";
import type { SqlClient } from "@/lib/infra/db/sql";
import { axis, insertGame, migratedPostgres } from "../../helpers/pglite";

// Booting PGlite (Postgres in WASM) can exceed the default 5 s test timeout on a loaded machine.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase Py contract, TypeScript side: the chunks the Python ingestion must produce
// (contracts/chunks/expected.json, checked by pytest) are read back by the search with the
// section and page the answer cites. Change the contract → both sides must still pass.

interface ContractChunk {
  ord: number;
  section: string;
  page: number | null;
  pinned: boolean;
  text: string;
}
const contract = JSON.parse(
  readFileSync(path.resolve(__dirname, "../../../contracts/chunks/expected.json"), "utf8"),
) as { chunks: ContractChunk[] };

let sql: SqlClient;
let index: PgChunkIndex;

beforeAll(async () => {
  ({ sql } = await migratedPostgres());
  index = new PgChunkIndex(sql);
  await insertGame(
    sql,
    "contrato",
    contract.chunks.map((c) => ({ ...c, page: c.page ?? undefined, embedding: axis(c.ord) })),
  );
});

describe("contrato de chunks (Python → TypeScript)", () => {
  it("o glossário volta como trecho fixo, com as subseções dentro", async () => {
    const pinned = await index.pinned("contrato");
    expect(pinned.map((c) => c.source)).toEqual(["Glossário de símbolos"]);
    expect(pinned[0]!.text).toContain("### Cores");
  });

  it("a busca devolve a seção com o intervalo de páginas para a citação", async () => {
    const [hit] = await index.search("contrato", { text: "viradas para cima", embedding: axis(3) }, 1);
    expect(hit).toMatchObject({ id: "contrato#3", source: "2. Turno › 2.2 Jogar (p. 3-4)" });
  });

  it("o bloco do manual cita a origem com a página", async () => {
    const [hit] = await index.search("contrato", { text: "baralho termina", embedding: axis(4) }, 1);
    const game = { name: "Jogo do Contrato", manualVersion: "1", language: "pt-BR" } as Parameters<
      typeof formatManualBlock
    >[0];
    const block = formatManualBlock(game, [hit!]);
    expect(block).toContain('origem="Fim de jogo (p. 5)"');
  });

  it("as duas partes de uma seção longa têm a mesma seção e ids diferentes", async () => {
    const hits = await index.search("contrato", { text: "partida", embedding: axis(5) }, 10);
    const variantes = hits.filter((h) => h.source === "Variantes (p. 5)").map((h) => h.id);
    expect(variantes.sort()).toEqual(["contrato#5", "contrato#6"]);
  });
});
