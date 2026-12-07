"""OpenAI embedder (text-embedding-3-small), tested with a fake client: no network, no tokens."""

from types import SimpleNamespace

import pytest

from ingestion.embed import EMBEDDING_DIMENSIONS, EMBEDDING_MODEL, OpenAIEmbedder


class FakeEmbeddings:
    def __init__(self, dims=1536):
        self.dims = dims
        self.calls = []

    def create(self, *, model, input):
        self.calls.append({"model": model, "input": list(input)})
        # The API may return the items out of order; each one carries its index.
        data = [
            SimpleNamespace(index=i, embedding=[float(len(t))] * self.dims) for i, t in enumerate(input)
        ]
        return SimpleNamespace(data=list(reversed(data)))


def client(dims=1536):
    return SimpleNamespace(embeddings=FakeEmbeddings(dims))


def test_mesmo_modelo_e_tamanho_do_lado_typescript():
    assert EMBEDDING_MODEL == "text-embedding-3-small"
    assert EMBEDDING_DIMENSIONS == 1536


def test_um_vetor_por_texto_na_ordem_em_lotes():
    c = client()
    out = OpenAIEmbedder(c, batch_size=2).embed(["a", "bb", "ccc"])
    assert [v[0] for v in out] == [1.0, 2.0, 3.0]
    assert [call["input"] for call in c.embeddings.calls] == [["a", "bb"], ["ccc"]]
    assert {call["model"] for call in c.embeddings.calls} == {"text-embedding-3-small"}


def test_lista_vazia_nao_chama_a_api():
    c = client()
    assert OpenAIEmbedder(c).embed([]) == []
    assert c.embeddings.calls == []


def test_tamanho_errado_e_erro():
    with pytest.raises(ValueError, match="1536"):
        OpenAIEmbedder(client(dims=768)).embed(["a"])
