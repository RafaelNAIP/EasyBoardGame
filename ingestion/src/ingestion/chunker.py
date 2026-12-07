"""clean.md → chunks. The rules are the cross-language contract in contracts/chunks/LEIA.md."""

from __future__ import annotations

import hashlib
import re
from dataclasses import dataclass, field

MAX_CHARS = 1200
"""Section bodies above this are split between paragraphs (a paragraph is never cut)."""

SEPARATOR = " › "

_HEADING = re.compile(r"^(#{1,6})\s+(.*?)\s*$")
_PAGE_MARKER = re.compile(r"^\s*<!--\s*p\.\s*(\d+)\s*-->\s*$")
_HEADING_PAGE = re.compile(r"\s*\(p\.\s*(\d+)[^)]*\)\s*$")
_GLOSSARY = re.compile(r"^gloss[aá]rio de s[ií]mbolos", re.IGNORECASE)


@dataclass(frozen=True)
class Chunk:
    ord: int
    section: str
    page: int | None
    pinned: bool
    text: str


@dataclass
class _Section:
    labels: list[str]
    pinned: bool
    # (line, page where the line sits)
    body: list[tuple[str, int | None]] = field(default_factory=list)


def manual_hash(text: str) -> str:
    """sha256 of the manual: the ingestion skips a game whose clean.md didn't change."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def chunk_manual(markdown: str, max_chars: int = MAX_CHARS) -> list[Chunk]:
    # Front matter and the "#" title need no special case: text before the first "##" is never kept.
    lines = markdown.replace("\r\n", "\n").replace("\r", "\n").split("\n")
    chunks: list[Chunk] = []
    for section in _sections(lines):
        for part in _parts(section, max_chars):
            chunks.append(_to_chunk(len(chunks), section, part))
    return chunks


def _sections(lines: list[str]) -> list[_Section]:
    sections: list[_Section] = []
    path: list[tuple[int, str]] = []
    current: _Section | None = None
    glossary_level: int | None = None
    page: int | None = None
    for line in lines:
        marker = _PAGE_MARKER.match(line)
        if marker:
            page = int(marker[1])
            continue
        heading = _HEADING.match(line)
        if heading is None:
            if current is not None:
                current.body.append((line, page))
            continue
        level, title = len(heading[1]), heading[2]
        if glossary_level is not None and level > glossary_level and current is not None:
            # Subsections of the glossary stay inside it: it is one pinned chunk.
            current.body.append((line, page))
            continue
        glossary_level = None
        heading_page = _HEADING_PAGE.search(title)
        if heading_page:
            page = int(heading_page[1])
            title = title[: heading_page.start()].rstrip()
        if level == 1:
            # Document title: not a section; text under it (before any ##) is left out.
            path, current = [], None
            continue
        path = [p for p in path if p[0] < level] + [(level, title)]
        pinned = _GLOSSARY.match(title) is not None
        current = _Section(labels=[t for _, t in path], pinned=pinned)
        sections.append(current)
        if pinned:
            glossary_level = level
    return sections


def _paragraphs(body: list[tuple[str, int | None]]) -> list[list[tuple[str, int | None]]]:
    paragraphs: list[list[tuple[str, int | None]]] = []
    current: list[tuple[str, int | None]] = []
    for line, page in body:
        if line.strip() == "":
            if current:
                paragraphs.append(current)
                current = []
        else:
            current.append((line.rstrip(), page))
    if current:
        paragraphs.append(current)
    return paragraphs


def _text(paragraphs: list[list[tuple[str, int | None]]]) -> str:
    return "\n\n".join("\n".join(line for line, _ in p) for p in paragraphs)


def _parts(section: _Section, max_chars: int) -> list[list[list[tuple[str, int | None]]]]:
    paragraphs = _paragraphs(section.body)
    if not paragraphs:
        return []
    if section.pinned:
        return [paragraphs]
    parts: list[list[list[tuple[str, int | None]]]] = []
    current: list[list[tuple[str, int | None]]] = []
    for paragraph in paragraphs:
        if current and len(_text(current + [paragraph])) > max_chars:
            parts.append(current)
            current = []
        current.append(paragraph)
    parts.append(current)
    return parts


def _to_chunk(ord_: int, section: _Section, part: list[list[tuple[str, int | None]]]) -> Chunk:
    pages = [page for paragraph in part for _, page in paragraph if page is not None]
    label = SEPARATOR.join(section.labels)
    first = min(pages) if pages else None
    if pages:
        last = max(pages)
        label += f" (p. {first})" if first == last else f" (p. {first}-{last})"
    return Chunk(ord=ord_, section=label, page=first, pinned=section.pinned, text=_text(part))
