"""Embeddings with OpenAI text-embedding-3-small: the same model and size as lib/llm/embeddings.ts."""

from __future__ import annotations

from typing import Any, Protocol

EMBEDDING_MODEL = "text-embedding-3-small"
EMBEDDING_DIMENSIONS = 1536


class Embedder(Protocol):
    def embed(self, texts: list[str]) -> list[list[float]]: ...


class OpenAIEmbedder:
    """Sends the texts in batches; `client` is an openai.OpenAI (or a fake with .embeddings.create)."""

    def __init__(self, client: Any, model: str = EMBEDDING_MODEL, batch_size: int = 100):
        self.client = client
        self.model = model
        self.batch_size = batch_size

    @classmethod
    def from_api_key(cls, api_key: str) -> OpenAIEmbedder:
        from openai import OpenAI

        return cls(OpenAI(api_key=api_key))

    def embed(self, texts: list[str]) -> list[list[float]]:
        vectors: list[list[float]] = []
        for start in range(0, len(texts), self.batch_size):
            batch = texts[start : start + self.batch_size]
            response = self.client.embeddings.create(model=self.model, input=batch)
            for item in sorted(response.data, key=lambda d: d.index):
                if len(item.embedding) != EMBEDDING_DIMENSIONS:
                    raise ValueError(
                        f"embedding com {len(item.embedding)} dimensões; o banco espera {EMBEDDING_DIMENSIONS}"
                    )
                vectors.append(list(item.embedding))
        return vectors
