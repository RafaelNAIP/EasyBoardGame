"""uv run relatorio: comparative report of the evals (evals/results/*.json), Phase R tables and charts.

Reads every run that has performance metrics (Phase R on), writes relatorio.md plus three SVG bar
charts (input tokens, cost per question, latency). Pure standard library: the charts are plain SVG
so the report needs no plotting package. The results stay out of Git (evals/results/ is ignored).
"""

from __future__ import annotations

import argparse
import json
import re
from dataclasses import dataclass
from pathlib import Path
from statistics import mean
from typing import Callable, Iterable
from xml.sax.saxutils import escape

REPO = Path(__file__).resolve().parents[3]
DEFAULT_DIR = REPO / "evals" / "results"

# Case ids are "<gameId>-<kind>-…": standard questions ("padrao") or the game's gabarito kinds.
_CASE_ID = re.compile(r"^(.+?)-(padrao|consulta|not-found|ensino)-")


@dataclass(frozen=True)
class Run:
    file: str
    started_at: str
    prompt: str
    model: str
    game: str
    mode: str
    passed: int
    total: int
    measured: int
    latency_p50: float
    latency_p95: float
    tokens_mean: float | None
    cost_usd: float | None

    @property
    def cost_per_question(self) -> float | None:
        return None if self.cost_usd is None or not self.measured else self.cost_usd / self.measured

    @property
    def is_rag(self) -> bool:
        return self.mode.startswith("rag")


def game_of(case_id: str) -> str:
    m = _CASE_ID.match(case_id)
    return m.group(1) if m else "?"


def mode_label(modes: Iterable[str | None]) -> str:
    """One label per run from each case's mode. A lesson from scratch uses the whole manual in RAG."""
    known = [m for m in modes if m]
    if not known:
        return "?"
    full = known.count("full_context")
    if full == len(known):
        return "full_context"
    if full == 0:
        return "rag"
    return f"rag ({full} de {len(known)} no manual inteiro)"


def _run_from(file: Path, data: dict) -> Run | None:
    perf = data.get("performance")
    if not perf:
        return None
    results = data.get("results", [])
    games = sorted({game_of(r["caseId"]) for r in results})
    return Run(
        file=file.name,
        started_at=data.get("startedAt", ""),
        prompt=data.get("promptVersion", "?"),
        model=data.get("model", "?"),
        game=" + ".join(games) or "?",
        mode=mode_label((r.get("metrics") or {}).get("retrievalMode") for r in results),
        passed=sum(1 for r in results if r.get("passed")),
        total=len(results),
        measured=perf.get("measured", 0),
        latency_p50=perf["latencyMs"]["p50"],
        latency_p95=perf["latencyMs"]["p95"],
        tokens_mean=(perf.get("inputTokens") or {}).get("mean"),
        cost_usd=perf.get("costUsd"),
    )


def load_runs(results_dir: Path) -> list[Run]:
    """Every *.json run with metrics, oldest first. Broken files and older runs are skipped."""
    runs: list[Run] = []
    for file in sorted(Path(results_dir).glob("*.json")):
        try:
            data = json.loads(file.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, UnicodeDecodeError):
            continue
        run = _run_from(file, data) if isinstance(data, dict) else None
        if run:
            runs.append(run)
    return sorted(runs, key=lambda r: r.started_at)


# ---------- formatting (pt-BR) ----------

def fmt_int(v: float | None) -> str:
    return "—" if v is None else f"{round(v):,}".replace(",", ".")


def fmt_usd(v: float | None, digits: int = 4) -> str:
    return "—" if v is None else "US$ " + f"{v:.{digits}f}".replace(".", ",")


def fmt_per_question(v: float | None) -> str:
    """Per-question costs are tiny (~US$ 0,0002 on a small manual): one more decimal place."""
    return fmt_usd(v, 5)


def _less_or_more(ratio: float) -> str:
    """rag/full ratio as "86% menos" or "28% mais" (never "-28% menos")."""
    pct = round(100 * abs(1 - ratio))
    return f"{pct}% menos" if ratio <= 1 else f"{pct}% mais"


def fmt_seconds(ms: float) -> str:
    return f"{ms / 1000:.1f}".replace(".", ",") + " s"


def _when(started_at: str) -> str:
    return started_at[:16].replace("T", " ")


def _label(r: Run) -> str:
    """Chart label: the long mixed-mode label is shortened so it never runs into the bar."""
    mode = "rag + aula inteira" if r.is_rag and r.mode != "rag" else r.mode
    return f"{_when(r.started_at)} · {r.game} · {mode}"


# ---------- Markdown ----------

def _comparison(runs: list[Run]) -> list[str]:
    """Per game, mean of the pure rag runs against the full_context runs."""
    lines: list[str] = []
    for game in sorted({r.game for r in runs}):
        rag = [r for r in runs if r.game == game and r.is_rag]
        full = [r for r in runs if r.game == game and r.mode == "full_context"]
        tok_r = [r.tokens_mean for r in rag if r.tokens_mean is not None]
        tok_f = [r.tokens_mean for r in full if r.tokens_mean is not None]
        cost_r = [c for c in (r.cost_per_question for r in rag) if c is not None]
        cost_f = [c for c in (r.cost_per_question for r in full) if c is not None]
        if not (tok_r and tok_f and cost_r and cost_f):
            continue
        tokens = _less_or_more(mean(tok_r) / mean(tok_f))
        cost = _less_or_more(mean(cost_r) / mean(cost_f))
        lines.append(
            f"- {game}: o `rag` usa {tokens} tokens de entrada e custa {cost} por "
            f"pergunta (média de {len(rag)} rodada(s) `rag` e {len(full)} `full_context`)."
        )
    return lines


def markdown(runs: list[Run]) -> str:
    out = [
        "# Relatório dos evals (Fase R)",
        "",
        f"{len(runs)} rodadas com métricas. Custo com o cache como ficou na rodada (perguntas seguidas: cache quente).",
        "",
        "| Data (UTC) | Jogo | Modo | Prompt | Acerto (gabarito da época) | Tokens de entrada (média) | Custo | Custo por pergunta | Latência p50 | Latência p95 |",
        "|---|---|---|---|---|---|---|---|---|---|",
    ]
    for r in runs:
        out.append(
            f"| {_when(r.started_at)} | {r.game} | {r.mode} | {r.prompt} | {r.passed}/{r.total} | "
            f"{fmt_int(r.tokens_mean)} | {fmt_usd(r.cost_usd)} | {fmt_per_question(r.cost_per_question)} | "
            f"{fmt_seconds(r.latency_p50)} | {fmt_seconds(r.latency_p95)} |"
        )
    comparison = _comparison(runs)
    if comparison:
        out += ["", "## RAG contra o manual inteiro", "", *comparison]
    out += [
        "",
        "## Gráficos",
        "",
        "![Tokens de entrada](tokens.svg)",
        "",
        "![Custo por pergunta](custo.svg)",
        "",
        "![Latência p50](latencia.svg)",
        "",
    ]
    return "\n".join(out)


# ---------- SVG ----------

_ROW, _LABEL_W, _BAR_W, _VALUE_W, _TOP = 26, 400, 320, 110, 40


def bar_chart_svg(title: str, rows: list[tuple[str, float]], fmt: Callable[[float], str]) -> str:
    """Horizontal bars, one per row, proportional to the largest value. White background, so it reads in a dark viewer too."""
    width = _LABEL_W + _BAR_W + _VALUE_W
    height = _TOP + _ROW * len(rows) + 10
    biggest = max((v for _, v in rows), default=0) or 1
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" '
        f'viewBox="0 0 {width} {height}" font-family="sans-serif" font-size="12" '
        'style="background:#ffffff">',
        f'<text x="8" y="22" font-size="14" font-weight="bold">{escape(title)}</text>',
    ]
    for i, (label, value) in enumerate(rows):
        y = _TOP + i * _ROW
        w = max(1.0, _BAR_W * value / biggest)
        parts.append(f'<text x="8" y="{y + 15}">{escape(label)}</text>')
        parts.append(f'<rect x="{_LABEL_W}" y="{y + 3}" width="{w:.1f}" height="16" fill="#3b6fd4"/>')
        parts.append(f'<text x="{_LABEL_W + w + 6:.1f}" y="{y + 15}">{escape(fmt(value))}</text>')
    parts.append("</svg>")
    return "\n".join(p for p in parts if p) + "\n"


def _charts(runs: list[Run]) -> dict[str, str]:
    return {
        "tokens.svg": bar_chart_svg(
            "Tokens de entrada por pergunta (média)",
            [(_label(r), r.tokens_mean) for r in runs if r.tokens_mean is not None],
            fmt_int,
        ),
        "custo.svg": bar_chart_svg(
            "Custo por pergunta (US$)",
            [(_label(r), r.cost_per_question) for r in runs if r.cost_per_question is not None],
            fmt_per_question,
        ),
        "latencia.svg": bar_chart_svg(
            "Latência p50", [(_label(r), r.latency_p50) for r in runs], fmt_seconds
        ),
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="relatorio", description="Relatório comparativo dos evals")
    parser.add_argument("--dir", type=Path, default=DEFAULT_DIR, help="pasta com os JSON dos evals")
    parser.add_argument("--saida", type=Path, default=None, help="pasta do relatório (padrão: <dir>/relatorio)")
    args = parser.parse_args(argv)

    runs = load_runs(args.dir)
    if not runs:
        print(f"Em {args.dir}: nenhuma rodada com métricas (rode `npm run eval` com a Fase R).")
        return 1
    out = args.saida or args.dir / "relatorio"
    out.mkdir(parents=True, exist_ok=True)
    (out / "relatorio.md").write_text(markdown(runs), encoding="utf-8")
    for name, svg in _charts(runs).items():
        (out / name).write_text(svg, encoding="utf-8")
    print(f"{len(runs)} rodadas no relatório: {out / 'relatorio.md'}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
