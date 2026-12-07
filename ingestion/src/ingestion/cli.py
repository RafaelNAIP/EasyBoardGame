"""uv run ingest --game <id>: manuais/<id>/clean.md → chunks → embeddings → Postgres (Neon)."""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlparse

from .chunker import Chunk, chunk_manual, manual_hash
from .embed import EMBEDDING_MODEL, Embedder, OpenAIEmbedder
from .store import GameRecord, ingest_game, needs_ingest

REPO = Path(__file__).resolve().parents[3]
_GAME_ID = re.compile(r"^[a-z0-9][a-z0-9-]*$")


def embedding_input(chunk: Chunk) -> str:
    """What gets embedded: the section path helps the search ("Turno › Comprar")."""
    return f"{chunk.section}\n{chunk.text}"


def load_manual(game_id: str, manuals_dir: Path) -> tuple[GameRecord, list[Chunk]]:
    if not _GAME_ID.match(game_id):
        raise ValueError(f"id de jogo inválido: {game_id!r} (só letras minúsculas, números e '-')")
    folder = Path(manuals_dir) / game_id
    clean, meta = folder / "clean.md", folder / "meta.json"
    if not clean.is_file() or not meta.is_file():
        raise FileNotFoundError(f"{folder} precisa ter clean.md e meta.json")
    text = clean.read_text(encoding="utf-8")
    info = json.loads(meta.read_text(encoding="utf-8"))
    game = GameRecord(
        id=game_id,
        name=info["name"],
        language=info["language"],
        manual_hash=manual_hash(text),
        embedding_model=EMBEDDING_MODEL,
    )
    return game, chunk_manual(text)


def run(game_id: str, manuals_dir: Path, conn: Any, embedder: Embedder, force: bool = False) -> dict:
    game, chunks = load_manual(game_id, manuals_dir)
    if not force and not needs_ingest(conn, game):
        return {"game": game_id, "chunks": len(chunks), "skipped": True}
    vectors = embedder.embed([embedding_input(c) for c in chunks])
    ingest_game(conn, game, chunks, vectors)
    return {"game": game_id, "chunks": len(chunks), "skipped": False}


def connect(url: str) -> Any:
    import ssl

    import pg8000.dbapi

    u = urlparse(url)
    sslmode = dict(p.split("=", 1) for p in u.query.split("&") if "=" in p).get("sslmode", "require")
    return pg8000.dbapi.connect(
        user=unquote(u.username or ""),
        password=unquote(u.password or ""),
        host=u.hostname,
        port=u.port or 5432,
        database=u.path.lstrip("/"),
        ssl_context=None if sslmode == "disable" else ssl.create_default_context(),
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="ingest", description="Ingere o manual de um jogo no Postgres (Fase R).")
    parser.add_argument("--game", required=True, help="id do jogo (pasta em manuais/)")
    parser.add_argument("--manuals-dir", type=Path, default=REPO / "manuais")
    parser.add_argument("--force", action="store_true", help="reingere mesmo sem mudança no manual")
    parser.add_argument("--dry-run", action="store_true", help="só mostra os chunks: sem banco e sem embeddings")
    parser.add_argument("--no-dotenv", action="store_true", help="não lê o .env.local da raiz")
    args = parser.parse_args(argv)

    if not args.no_dotenv:
        from dotenv import load_dotenv

        load_dotenv(REPO / ".env.local", override=False)

    try:
        if args.dry_run:
            _, chunks = load_manual(args.game, args.manuals_dir)
            print(f"{args.game}: {len(chunks)} chunks")
            for c in chunks:
                fixed = " [fixo]" if c.pinned else ""
                print(f"  {c.ord:>3}  {c.section}{fixed}  ({len(c.text)} caracteres)")
            return 0

        key = os.environ.get("EMBEDDINGS_API_KEY")
        url = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
        if not key or not url:
            print("Defina EMBEDDINGS_API_KEY e DATABASE_URL_UNPOOLED (ou DATABASE_URL) no .env.local", file=sys.stderr)
            return 2
        conn = connect(url)
        try:
            result = run(args.game, args.manuals_dir, conn, OpenAIEmbedder.from_api_key(key), force=args.force)
        finally:
            conn.close()
    except (FileNotFoundError, ValueError) as err:
        print(str(err), file=sys.stderr)
        return 2

    if result["skipped"]:
        print(f"{args.game}: manual sem mudança, nada a fazer ({result['chunks']} chunks no banco). Use --force para refazer.")
    else:
        print(f"{args.game}: {result['chunks']} chunks gravados com {EMBEDDING_MODEL}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
