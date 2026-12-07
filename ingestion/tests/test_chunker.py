"""clean.md → chunks. The contract fixture is shared with the TypeScript side (contracts/chunks)."""

import json
from dataclasses import asdict

from conftest import CONTRACT
from ingestion.chunker import Chunk, chunk_manual, manual_hash


def expected_contract():
    return json.loads((CONTRACT / "expected.json").read_text(encoding="utf-8"))


def test_contrato_gera_exatamente_os_chunks_esperados():
    exp = expected_contract()
    got = chunk_manual((CONTRACT / "clean.md").read_text(encoding="utf-8"), max_chars=exp["maxChars"])
    assert [asdict(c) for c in got] == exp["chunks"]


def test_tamanho_padrao_e_o_do_contrato():
    md = (CONTRACT / "clean.md").read_text(encoding="utf-8")
    assert chunk_manual(md) == chunk_manual(md, max_chars=expected_contract()["maxChars"])


def test_crlf_gera_os_mesmos_chunks():
    md = (CONTRACT / "clean.md").read_text(encoding="utf-8")
    assert chunk_manual(md.replace("\n", "\r\n")) == chunk_manual(md)


def test_manual_sem_glossario_nao_tem_chunk_fixo():
    got = chunk_manual("## 1. Regras (p. 1)\nJogue.\n")
    assert got == [Chunk(ord=0, section="1. Regras (p. 1)", page=1, pinned=False, text="Jogue.")]


def test_sem_pagina_nenhuma_a_secao_fica_sem_p():
    got = chunk_manual("## Regras\nJogue.\n\n## Fim\nAcaba.\n")
    assert [(c.section, c.page) for c in got] == [("Regras", None), ("Fim", None)]


def test_paragrafo_maior_que_o_limite_fica_inteiro():
    longo = "x" * 50
    got = chunk_manual(f"## A\n{longo}\n\ncurto\n", max_chars=20)
    assert [c.text for c in got] == [longo, "curto"]
    assert [c.ord for c in got] == [0, 1]


def test_glossario_nunca_e_dividido():
    corpo = "\n\n".join(f"- **[s{i}]**: símbolo {i}." for i in range(10))
    got = chunk_manual(f"## Glossário de símbolos\n{corpo}\n\n## A\nTexto.\n", max_chars=30)
    assert got[0].pinned and got[0].text == corpo
    assert len(got) == 2


def test_manual_vazio_ou_so_titulo_nao_gera_chunks():
    assert chunk_manual("") == []
    assert chunk_manual("# Título\n\nIntrodução solta antes de qualquer seção.\n") == []


def test_hash_muda_quando_o_manual_muda():
    assert manual_hash("a") == manual_hash("a")
    assert manual_hash("a") != manual_hash("b")
    assert len(manual_hash("a")) == 64
