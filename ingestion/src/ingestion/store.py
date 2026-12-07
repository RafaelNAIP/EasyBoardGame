"""Writes a game's chunks to Postgres (schema in db/migrations, shared with the TypeScript side)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Sequence

from .chunker import Chunk


@dataclass(frozen=True)
class GameRecord:
    id: str
    name: str
    language: str
    manual_hash: str
    embedding_model: str


def needs_ingest(conn: Any, game: GameRecord) -> bool:
    """True if the game is missing or its manual or embedding model changed since the last ingestion."""
    cur = conn.cursor()
    cur.execute("select manual_hash, embedding_model from games where id = %s", (game.id,))
    row = cur.fetchone()
    conn.rollback()  # read-only: close the implicit transaction
    return row is None or tuple(row) != (game.manual_hash, game.embedding_model)


def ingest_game(conn: Any, game: GameRecord, chunks: Sequence[Chunk], embeddings: Sequence[Sequence[float]]) -> None:
    """Replaces the game's chunks in ONE transaction: a failure leaves the previous version intact."""
    if len(chunks) != len(embeddings):
        raise ValueError(f"{len(chunks)} chunks e {len(embeddings)} embeddings")
    cur = conn.cursor()
    try:
        cur.execute(
            """insert into games (id, name, language, manual_hash, embedding_model, ingested_at)
               values (%s, %s, %s, %s, %s, now())
               on conflict (id) do update set name = excluded.name, language = excluded.language,
                 manual_hash = excluded.manual_hash, embedding_model = excluded.embedding_model,
                 ingested_at = now()""",
            (game.id, game.name, game.language, game.manual_hash, game.embedding_model),
        )
        cur.execute("delete from chunks where game_id = %s", (game.id,))
        for chunk, vector in zip(chunks, embeddings):
            cur.execute(
                """insert into chunks (id, game_id, ord, section, page, pinned, text, embedding)
                   values (%s, %s, %s, %s, %s, %s, %s, %s::vector)""",
                (
                    f"{game.id}#{chunk.ord}",
                    game.id,
                    chunk.ord,
                    chunk.section,
                    chunk.page,
                    chunk.pinned,
                    chunk.text,
                    "[" + ",".join(repr(float(x)) for x in vector) + "]",
                ),
            )
        conn.commit()
    except Exception:
        conn.rollback()
        raise
