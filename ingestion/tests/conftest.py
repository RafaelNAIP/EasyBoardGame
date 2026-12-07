"""Shared fixtures: a real Postgres (PGlite + pgvector over TCP) with the project's migrations."""

import shutil
import subprocess
from pathlib import Path

import pg8000.dbapi
import pytest

REPO = Path(__file__).resolve().parents[2]
CONTRACT = REPO / "contracts" / "chunks"


@pytest.fixture(scope="session")
def pg_port():
    npx = shutil.which("npx")
    if npx is None:
        pytest.fail("npx não encontrado: os testes de banco sobem o PGlite com Node (rode npm ci na raiz)")
    proc = subprocess.Popen(
        [npx, "tsx", str(Path(__file__).with_name("pglite_server.ts"))],
        cwd=REPO,
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        text=True,
    )
    assert proc.stdout is not None
    line = proc.stdout.readline().strip()
    if not line.startswith("PORT="):
        proc.kill()
        pytest.fail(f"o servidor PGlite não subiu: {line!r}")
    yield int(line.removeprefix("PORT="))
    proc.terminate()
    proc.wait(timeout=10)


@pytest.fixture
def conn(pg_port):
    """A fresh connection with empty tables (schema already migrated)."""
    c = pg8000.dbapi.connect(user="postgres", host="127.0.0.1", port=pg_port, database="postgres")
    cur = c.cursor()
    cur.execute("truncate games cascade")
    c.commit()
    yield c
    c.close()


class FakeEmbedder:
    """Deterministic vectors: chunk i points at axis i (1536 dims). Counts the calls."""

    def __init__(self, dims: int = 1536):
        self.dims = dims
        self.calls: list[list[str]] = []

    def embed(self, texts: list[str]) -> list[list[float]]:
        self.calls.append(list(texts))
        out = []
        for i, _ in enumerate(texts):
            v = [0.0] * self.dims
            v[i % self.dims] = 1.0
            out.append(v)
        return out


@pytest.fixture
def fake_embedder():
    return FakeEmbedder()
