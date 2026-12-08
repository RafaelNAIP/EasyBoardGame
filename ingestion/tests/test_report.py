"""uv run relatorio: reads evals/results/*.json and writes the comparison tables and charts (Phase R)."""

import json
import re

import pytest

from ingestion.report import bar_chart_svg, game_of, load_runs, main, markdown, mode_label


def case(case_id, passed=True, mode="rag", tokens=7000):
    return {
        "caseId": case_id,
        "passed": passed,
        "answer": "…",
        "failures": [] if passed else ["x"],
        "metrics": {"latencyMs": 3000, "inputTokens": tokens, "outputTokens": 500, "costUsd": 0.001, "retrievalMode": mode},
    }


def report(started, prompt="2026-12-08.1", cases=None, perf=True, cost=0.0366, tokens=7003):
    cases = cases if cases is not None else [case("rainbow-six-siege-padrao-vitoria"), case("rainbow-six-siege-consulta-janela", passed=False)]
    data = {
        "promptVersion": prompt,
        "model": "claude-haiku-5-5 · effort low",
        "baseUrl": "http://localhost:3121",
        "startedAt": started,
        "summary": {"total": len(cases), "passed": sum(c["passed"] for c in cases), "failed": 0, "passRate": 0},
        "results": cases,
    }
    if perf:
        data["performance"] = {
            "measured": len(cases),
            "latencyMs": {"p50": 3400, "p95": 8400},
            "inputTokens": {"mean": tokens, "p50": tokens},
            "costUsd": cost,
            "retrievalModes": sorted({c["metrics"]["retrievalMode"] for c in cases}),
        }
    return data


@pytest.fixture
def results(tmp_path):
    def write(name, data):
        (tmp_path / name).write_text(json.dumps(data) if not isinstance(data, str) else data, encoding="utf-8")

    write("a.json", report("2026-12-08T14:31:27.291Z"))  # newer run, older-sorting name
    write("b.json", report("2026-12-08T14:29:57.977Z", cost=0.0464, tokens=48757,
                           cases=[case("rainbow-six-siege-padrao-vitoria", mode="full_context", tokens=48757)]))
    write("antigo.json", report("2026-12-01T10:00:00.000Z", perf=False))  # before Phase R: no metrics
    write("quebrado.json", "{ não é json")
    write("revisao-rainbow-six-siege.md", "# revisão")
    return tmp_path


# ---------- reading ----------

def test_le_so_rodadas_com_metricas_em_ordem_de_data(results):
    runs = load_runs(results)
    assert [r.file for r in runs] == ["b.json", "a.json"]


def test_cada_rodada_traz_jogo_modo_acerto_e_metricas(results):
    a, b = load_runs(results)
    assert (a.game, a.mode, a.prompt, a.passed, a.total) == ("rainbow-six-siege", "full_context", "2026-12-08.1", 1, 1)
    assert (b.game, b.mode, b.passed, b.total) == ("rainbow-six-siege", "rag", 1, 2)
    assert (b.latency_p50, b.latency_p95, b.tokens_mean, b.cost_usd) == (3400, 8400, 7003, 0.0366)
    assert b.cost_per_question == pytest.approx(0.0183)


@pytest.mark.parametrize(
    "case_id, game",
    [
        ("rainbow-six-siege-padrao-icone-olho", "rainbow-six-siege"),
        ("exemplo-consulta-desempate", "exemplo"),
        ("exemplo-not-found-expansao", "exemplo"),
        ("rainbow-six-siege-ensino-do-zero", "rainbow-six-siege"),
        ("caso-solto", "?"),
    ],
)
def test_jogo_vem_do_id_do_caso(case_id, game):
    assert game_of(case_id) == game


def test_rodada_com_dois_jogos_lista_os_dois(tmp_path):
    cases = [case("exemplo-padrao-vitoria"), case("rainbow-six-siege-padrao-vitoria")]
    (tmp_path / "x.json").write_text(json.dumps(report("2026-12-08T10:00:00Z", cases=cases)), encoding="utf-8")
    assert load_runs(tmp_path)[0].game == "exemplo + rainbow-six-siege"


def test_modo_de_cada_caso_vira_um_rotulo():
    assert mode_label(["rag"] * 3) == "rag"
    assert mode_label(["full_context"] * 2) == "full_context"
    # Phase R: a lesson from scratch goes to the whole manual even in RAG mode.
    assert mode_label(["rag"] * 43 + ["full_context"]) == "rag (1 de 44 no manual inteiro)"
    assert mode_label([None, None]) == "?"


# ---------- output ----------

def test_markdown_tem_uma_linha_por_rodada_com_numeros_em_portugues(results):
    md = markdown(load_runs(results))
    rows = [line for line in md.splitlines() if line.startswith("| 2026-")]
    assert rows == [
        "| 2026-12-08 14:29 | rainbow-six-siege | full_context | 2026-12-08.1 | 1/1 | 48.757 | US$ 0,0464 | US$ 0,04640 | 3,4 s | 8,4 s |",
        "| 2026-12-08 14:31 | rainbow-six-siege | rag | 2026-12-08.1 | 1/2 | 7.003 | US$ 0,0366 | US$ 0,01830 | 3,4 s | 8,4 s |",
    ]


def test_markdown_compara_rag_com_full_context_por_jogo(results):
    md = markdown(load_runs(results))
    # rag vs full_context for the same game: input tokens -86%, cost per question -61%.
    assert "rainbow-six-siege: o `rag` usa 86% menos tokens de entrada" in md
    assert "custa 61% menos por pergunta" in md
    # Grades come from the gabarito of each run's day (the grader changed during Phase R).
    assert "| Acerto (gabarito da época) |" in md


def test_rag_mais_caro_diz_mais_e_nao_menos_negativo(tmp_path):
    full = [case("exemplo-padrao-vitoria", mode="full_context", tokens=2234)]
    (tmp_path / "f.json").write_text(json.dumps(report("2026-12-08T12:07:00Z", cases=full, cost=0.0025, tokens=2234)), encoding="utf-8")
    rag = [case("exemplo-padrao-vitoria", tokens=2400)]
    (tmp_path / "r.json").write_text(json.dumps(report("2026-12-08T12:08:00Z", cases=rag, cost=0.0032, tokens=2400)), encoding="utf-8")
    md = markdown(load_runs(tmp_path))
    assert "exemplo: o `rag` usa 7% mais tokens de entrada e custa 28% mais por pergunta" in md


def test_grafico_svg_tem_uma_barra_por_linha_e_escapa_o_texto():
    svg = bar_chart_svg("Tokens <entrada> & cache", [("a", 48757), ("b & c", 7003)], lambda v: f"{v:.0f}")
    assert svg.startswith("<svg") and svg.rstrip().endswith("</svg>")
    assert "background:#ffffff" in svg  # readable in a dark viewer too
    assert len(re.findall(r"<rect ", svg)) == 2
    assert "Tokens &lt;entrada&gt; &amp; cache" in svg
    assert "b &amp; c" in svg
    widths = [float(w) for w in re.findall(r'<rect [^>]*width="([\d.]+)"', svg)]
    assert widths[0] > widths[1] > 0  # proportional to the value


def test_grafico_sem_linhas_nao_quebra():
    assert len(re.findall(r"<rect ", bar_chart_svg("vazio", [], str))) == 0


def test_cli_escreve_relatorio_e_graficos(results, tmp_path, capsys):
    out = tmp_path / "saida"
    assert main(["--dir", str(results), "--saida", str(out)]) == 0
    assert sorted(p.name for p in out.iterdir()) == ["custo.svg", "latencia.svg", "relatorio.md", "tokens.svg"]
    assert "2 rodadas" in capsys.readouterr().out
    assert "![Tokens de entrada](tokens.svg)" in (out / "relatorio.md").read_text(encoding="utf-8")


def test_cli_sem_rodadas_avisa_e_sai_com_erro(tmp_path, capsys):
    assert main(["--dir", str(tmp_path), "--saida", str(tmp_path / "s")]) == 1
    assert "nenhuma rodada com métricas" in capsys.readouterr().out
