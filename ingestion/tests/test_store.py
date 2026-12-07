"""Upsert into Postgres (same schema as production, from db/migrations)."""

import pytest

from ingestion.chunker import Chunk
from ingestion.store import GameRecord, ingest_game, needs_ingest

GAME = GameRecord(id="azul", name="Azul", language="pt-BR", manual_hash="h1", embedding_model="m1")
CHUNKS = [
    Chunk(ord=0, section="Glossário de símbolos", page=None, pinned=True, text="[PV] estrela"),
    Chunk(ord=1, section="1. Objetivo (p. 2)", page=2, pinned=False, text="Vence quem tiver mais [PV]."),
]


def vec(i):
    v = [0.0] * 1536
    v[i] = 1.0
    return v


def rows(conn, sql, params=()):
    cur = conn.cursor()
    cur.execute(sql, params)
    return [list(r) for r in cur.fetchall()]  # pg8000 returns a tuple of lists


def test_grava_o_jogo_e_os_chunks_com_id_jogo_ordem(conn):
    ingest_game(conn, GAME, CHUNKS, [vec(0), vec(1)])
    assert rows(conn, "select id, name, language, manual_hash, embedding_model from games") == [
        ["azul", "Azul", "pt-BR", "h1", "m1"]
    ]
    assert rows(conn, "select id, game_id, ord, section, page, pinned, text from chunks order by ord") == [
        ["azul#0", "azul", 0, "Glossário de símbolos", None, True, "[PV] estrela"],
        ["azul#1", "azul", 1, "1. Objetivo (p. 2)", 2, False, "Vence quem tiver mais [PV]."],
    ]


def test_o_embedding_gravado_e_o_do_chunk(conn):
    ingest_game(conn, GAME, CHUNKS, [vec(0), vec(1)])
    # Cosine distance 0 = same vector: chunk 1 got vec(1), not vec(0).
    got = rows(conn, "select id from chunks order by embedding <=> %s::vector limit 1", ("[" + ",".join(map(str, vec(1))) + "]",))
    assert got == [["azul#1"]]


def test_reingerir_substitui_tudo_sem_sobrar_chunk_velho(conn):
    ingest_game(conn, GAME, CHUNKS, [vec(0), vec(1)])
    novo = GameRecord(**{**GAME.__dict__, "manual_hash": "h2"})
    ingest_game(conn, novo, CHUNKS[:1], [vec(0)])
    assert rows(conn, "select id from chunks") == [["azul#0"]]
    assert rows(conn, "select manual_hash from games") == [["h2"]]


def test_falha_no_meio_desfaz_tudo(conn):
    ingest_game(conn, GAME, CHUNKS, [vec(0), vec(1)])
    novo = GameRecord(**{**GAME.__dict__, "manual_hash": "h2"})
    with pytest.raises(Exception):
        ingest_game(conn, novo, CHUNKS, [vec(0), [1.0, 0.0]])  # 2nd vector has the wrong size
    assert rows(conn, "select id from chunks order by ord") == [["azul#0"], ["azul#1"]]
    assert rows(conn, "select manual_hash from games") == [["h1"]]


def test_quantidade_de_vetores_diferente_dos_chunks_e_erro(conn):
    with pytest.raises(ValueError):
        ingest_game(conn, GAME, CHUNKS, [vec(0)])
    assert rows(conn, "select count(*) from games") == [[0]]


def test_precisa_ingerir_so_quando_o_manual_ou_o_modelo_mudam(conn):
    assert needs_ingest(conn, GAME) is True
    ingest_game(conn, GAME, CHUNKS, [vec(0), vec(1)])
    assert needs_ingest(conn, GAME) is False
    assert needs_ingest(conn, GameRecord(**{**GAME.__dict__, "manual_hash": "h2"})) is True
    assert needs_ingest(conn, GameRecord(**{**GAME.__dict__, "embedding_model": "m2"})) is True
