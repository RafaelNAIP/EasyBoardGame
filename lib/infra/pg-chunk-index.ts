import type { ChunkIndex, ChunkQuery } from "../core/ports";
import type { ContextChunk, GameId } from "../core/types";
import type { SqlClient } from "./db/sql";

/** Reciprocal Rank Fusion constant (the usual value from the original paper). */
const RRF_K = 60;
/** Best possible RRF score: first place in both lists. Divides the score into 0..1. */
const RRF_MAX = 2 / (RRF_K + 1);

interface ChunkRow {
  id: string;
  game_id: string;
  section: string;
  text: string;
  score?: number;
}

/**
 * Hybrid search in Postgres: meaning (pgvector, cosine distance) and exact words (full-text,
 * websearch syntax, so user input never breaks the query), merged by Reciprocal Rank Fusion.
 * Pinned chunks never take a search slot: the retriever always sends them.
 */
export class PgChunkIndex implements ChunkIndex {
  constructor(private readonly sql: SqlClient) {}

  async search(gameId: GameId, query: ChunkQuery, topK: number): Promise<ContextChunk[]> {
    const candidates = Math.max(topK * 4, 20);
    const rows = await this.sql.query<ChunkRow>(
      `with sem as (
         select id, row_number() over (order by embedding <=> $2::vector) as r
         from chunks where game_id = $1 and not pinned
         order by embedding <=> $2::vector limit $4
       ),
       kw as (
         select id, row_number() over (order by ts_rank_cd(tsv, q) desc) as r
         from chunks, websearch_to_tsquery('simple', $3) q
         where game_id = $1 and not pinned and tsv @@ q
         order by ts_rank_cd(tsv, q) desc limit $4
       ),
       fused as (
         select coalesce(sem.id, kw.id) as id,
                coalesce(1.0 / (${RRF_K} + sem.r), 0) + coalesce(1.0 / (${RRF_K} + kw.r), 0) as rrf
         from sem full outer join kw on sem.id = kw.id
       )
       select c.id, c.game_id, c.section, c.text, (f.rrf / ${RRF_MAX})::float8 as score
       from fused f join chunks c on c.id = f.id
       order by f.rrf desc, c.ord
       limit $5`,
      [gameId, toVector(query.embedding), keywordQuery(query.text), candidates, topK],
    );
    return rows.map((r) => ({ ...toChunk(r), score: Math.min(1, Number(r.score)) }));
  }

  async pinned(gameId: GameId): Promise<ContextChunk[]> {
    const rows = await this.sql.query<ChunkRow>(
      "select id, game_id, section, text from chunks where game_id = $1 and pinned order by ord",
      [gameId],
    );
    return rows.map(toChunk);
  }
}

const toVector = (v: number[]) => `[${v.join(",")}]`;

/** Words shorter than this are mostly connectives (a, de, com, que, uma) in pt-BR and en. */
const MIN_KEYWORD_LENGTH = 4;

/**
 * Turns a natural-language question into an OR query in websearch syntax ("empate or moeda"):
 * a chunk needs only one important word, not all of them. Only letters and digits survive, so the
 * user can't inject query operators.
 * Exported only so a test can pin that protection (hence @public, for knip).
 *
 * @public
 */
export function keywordQuery(question: string): string {
  const words = question.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words.filter((w) => w.length >= MIN_KEYWORD_LENGTH))].join(" or ");
}

function toChunk(r: ChunkRow): ContextChunk {
  return { id: r.id, gameId: r.game_id as GameId, source: r.section, text: r.text };
}
