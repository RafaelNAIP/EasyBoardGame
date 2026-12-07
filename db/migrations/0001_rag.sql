-- Phase R: manuals split into chunks with embeddings (RAG).
-- Contract with the Python ingestion (Phase Py): same tables, same model and size.
create extension if not exists vector;

-- One row per indexed game; manual_hash tells the ingestion whether clean.md changed.
create table games (
  id text primary key,
  name text not null,
  language text not null,
  manual_hash text not null,
  embedding_model text not null,
  ingested_at timestamptz not null default now()
);

-- Chunks of a manual. pinned = always sent (the symbol glossary), never competes in the search.
-- tsv uses the 'simple' config: no stemming, works the same for pt-BR and en manuals.
create table chunks (
  id text primary key,
  game_id text not null references games(id) on delete cascade,
  ord integer not null,
  section text not null,
  page integer,
  pinned boolean not null default false,
  text text not null,
  embedding vector(1536) not null,
  tsv tsvector generated always as (to_tsvector('simple', section || ' ' || text)) stored,
  unique (game_id, ord)
);

create index chunks_embedding_hnsw on chunks using hnsw (embedding vector_cosine_ops);
create index chunks_tsv_gin on chunks using gin (tsv);
create index chunks_game on chunks (game_id);
