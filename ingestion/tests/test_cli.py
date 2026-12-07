"""uv run ingest --game <id>: reads manuais/<id>/clean.md + meta.json and fills the database."""

import json

import pytest

from conftest import CONTRACT
from ingestion.cli import main, run


@pytest.fixture
def manuals(tmp_path):
    game = tmp_path / "contrato"
    game.mkdir()
    (game / "clean.md").write_text((CONTRACT / "clean.md").read_text(encoding="utf-8"), encoding="utf-8")
    (game / "meta.json").write_text(json.dumps({"id": "contrato", "name": "Jogo do Contrato", "language": "pt-BR"}), encoding="utf-8")
    return tmp_path


def count(conn, sql):
    cur = conn.cursor()
    cur.execute(sql)
    return cur.fetchone()[0]


def test_ingere_o_jogo_com_nome_e_idioma_do_meta(conn, manuals, fake_embedder):
    result = run("contrato", manuals, conn, fake_embedder)
    assert result == {"game": "contrato", "chunks": 7, "skipped": False}
    assert count(conn, "select count(*) from chunks where game_id = 'contrato'") == 7
    cur = conn.cursor()
    cur.execute("select name, language, embedding_model from games")
    assert [list(r) for r in cur.fetchall()] == [["Jogo do Contrato", "pt-BR", "text-embedding-3-small"]]


def test_o_texto_enviado_para_o_embedding_leva_a_secao(conn, manuals, fake_embedder):
    run("contrato", manuals, conn, fake_embedder)
    textos = [t for call in fake_embedder.calls for t in call]
    assert textos[1] == "1. Objetivo (p. 2)\nVence quem tiver mais [moeda] no fim."


def test_manual_igual_nao_gasta_embedding_de_novo(conn, manuals, fake_embedder):
    run("contrato", manuals, conn, fake_embedder)
    chamadas = len(fake_embedder.calls)
    assert run("contrato", manuals, conn, fake_embedder) == {"game": "contrato", "chunks": 7, "skipped": True}
    assert len(fake_embedder.calls) == chamadas


def test_force_reingere_mesmo_igual(conn, manuals, fake_embedder):
    run("contrato", manuals, conn, fake_embedder)
    assert run("contrato", manuals, conn, fake_embedder, force=True)["skipped"] is False


def test_manual_mudou_reingere(conn, manuals, fake_embedder):
    run("contrato", manuals, conn, fake_embedder)
    clean = manuals / "contrato" / "clean.md"
    clean.write_text(clean.read_text(encoding="utf-8") + "\n## Errata\nNova regra.\n", encoding="utf-8")
    assert run("contrato", manuals, conn, fake_embedder) == {"game": "contrato", "chunks": 8, "skipped": False}


def test_jogo_inexistente_ou_id_com_barra_e_erro(conn, manuals, fake_embedder):
    with pytest.raises(FileNotFoundError):
        run("fantasma", manuals, conn, fake_embedder)
    with pytest.raises(ValueError):
        run("../contrato", manuals, conn, fake_embedder)


def test_dry_run_lista_os_chunks_sem_banco_nem_chave(manuals, capsys, monkeypatch):
    monkeypatch.delenv("EMBEDDINGS_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL_UNPOOLED", raising=False)
    code = main(["--game", "contrato", "--manuals-dir", str(manuals), "--dry-run", "--no-dotenv"])
    out = capsys.readouterr().out
    assert code == 0
    assert "7 chunks" in out
    assert "2. Turno › 2.2 Jogar (p. 3-4)" in out


def test_sem_chave_ou_banco_falha_com_mensagem_clara(manuals, capsys, monkeypatch):
    monkeypatch.delenv("EMBEDDINGS_API_KEY", raising=False)
    monkeypatch.delenv("DATABASE_URL", raising=False)
    monkeypatch.delenv("DATABASE_URL_UNPOOLED", raising=False)
    code = main(["--game", "contrato", "--manuals-dir", str(manuals), "--no-dotenv"])
    assert code == 2
    assert "EMBEDDINGS_API_KEY" in capsys.readouterr().err
