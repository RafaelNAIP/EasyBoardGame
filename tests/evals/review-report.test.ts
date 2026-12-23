import { describe, expect, it } from "vitest";
import { approve } from "../../evals/approval";
import { formatReviewMarkdown, type ReviewInput } from "../../evals/review-report";
import type { EvalCase, EvalResult } from "../../evals/types";

// Review report (A4) in Markdown: attached to the game's Pull Request.

const CASES: EvalCase[] = [
  { id: "azul-a", gameId: "azul", question: "Quantas moedas?", mode: "consulta", expect: "answer", mustInclude: ["3"] },
  { id: "azul-b", gameId: "azul", question: "Como se vence?", mode: "consulta", expect: "answer" },
  { id: "azul-t", gameId: "azul", question: "Quanto custa?", mode: "consulta", expect: "not_found" },
];

const ok = (caseId: string, answer = "Resposta."): EvalResult => ({ caseId, passed: true, answer, failures: [] });
const fail = (caseId: string, answer: string, failures: string[], invalidPages?: number[]): EvalResult => ({
  caseId,
  passed: false,
  answer,
  failures,
  ...(invalidPages && { invalidPages }),
});

function input(results: EvalResult[]): ReviewInput {
  return {
    gameId: "azul",
    gameName: "Azul",
    manualVersion: "2ª ed.",
    date: new Date("2026-12-03T15:04:05Z"),
    model: "claude-haiku-5-5 · effort low",
    promptVersion: "v7",
    lint: { warnings: 1, pages: 12, tokensEstimate: 46071 },
    cases: CASES,
    results,
    approval: approve(CASES, results),
  };
}

const ALL_OK = [ok("azul-a"), ok("azul-b"), ok("azul-t")];

describe("formatReviewMarkdown · cabeçalho e resultado", () => {
  it("começa com o nome e o id do jogo", () => {
    expect(formatReviewMarkdown(input(ALL_OK)).split("\n")[0]).toBe("# Revisão: Azul (`azul`)");
  });

  it("aprovado → linha de resultado aprovada, sem motivos", () => {
    const md = formatReviewMarkdown(input(ALL_OK));
    expect(md).toContain("**Resultado: ✅ APROVADO**");
    expect(md).not.toContain("REPROVADO");
    expect(md).not.toContain("Motivos");
  });

  it("reprovado → linha reprovada e os motivos do approve(), um por linha", () => {
    const results = [ok("azul-a"), ok("azul-b"), fail("azul-t", "Custa R$ 200.", ['esperava "não encontrei"'])];
    const md = formatReviewMarkdown(input(results));
    expect(md).toContain("**Resultado: ❌ REPROVADO**");
    expect(md).not.toContain("✅ APROVADO");
    for (const reason of approve(CASES, results).reasons) expect(md).toContain(`- ${reason}`);
  });

  it("dados da rodada: data, modelo, versão do prompt e do manual, páginas, tokens e avisos", () => {
    const md = formatReviewMarkdown(input(ALL_OK));
    for (const t of [
      "2026-12-03",
      "claude-haiku-5-5 · effort low",
      "v7",
      "2ª ed.",
      "12 páginas",
      "~46.071 tokens",
      "1 aviso(s) do validador",
    ]) {
      expect(md).toContain(t);
    }
    expect(md).toContain("- Data: 2026-12-03\n"); // day only, no time
  });

  it("placar: armadilhas, perguntas com resposta e páginas inventadas", () => {
    const results = [ok("azul-a"), fail("azul-b", "Vence quem… (Fonte: p. 99)", ["página 99 não existe"], [99]), ok("azul-t")];
    const md = formatReviewMarkdown(input(results));
    expect(md).toContain("- Armadilhas: 1/1");
    expect(md).toContain("- Perguntas com resposta: 1/2");
    expect(md).toContain("- Páginas inventadas: 99");
    expect(formatReviewMarkdown(input(ALL_OK))).toContain("- Páginas inventadas: nenhuma");
  });
});

describe("formatReviewMarkdown · perguntas", () => {
  it("lista todas as perguntas, na ordem, com ✓ ou ✗", () => {
    const md = formatReviewMarkdown(input([ok("azul-a"), fail("azul-b", "x", ["faltou"]), ok("azul-t")]));
    const lines = md.split("\n").filter((l) => /^- [✓✗] /.test(l));
    expect(lines).toEqual([
      "- ✓ `azul-a`: Quantas moedas?",
      "- ✗ `azul-b`: Como se vence?",
      "- ✓ `azul-t`: Quanto custa?",
    ]);
  });

  it("sem falhas → 'Nenhuma falha.'", () => {
    const md = formatReviewMarkdown(input(ALL_OK));
    expect(md).toContain("## Falhas\n\nNenhuma falha.");
  });

  it("cada falha mostra a pergunta, os motivos e a resposta citada linha a linha", () => {
    const md = formatReviewMarkdown(
      input([ok("azul-a"), fail("azul-b", "Linha 1\nLinha 2", ["faltou: 3", "sem citação"]), ok("azul-t")]),
    );
    const section = md.slice(md.indexOf("## Falhas"));
    expect(section).toContain("### `azul-b`");
    expect(section).toContain("**Pergunta:** Como se vence?");
    expect(section).toContain("**Motivo:** faltou: 3; sem citação");
    expect(section).toContain("> Linha 1\n> Linha 2");
    expect(section).not.toContain("`azul-a`");
  });

  it("resposta longa é cortada em 600 caracteres, com '…'", () => {
    const long = "a".repeat(800);
    const md = formatReviewMarkdown(input([ok("azul-a"), fail("azul-b", long, ["faltou"]), ok("azul-t")]));
    expect(md).toContain(`> ${"a".repeat(600)}…`);
    expect(md).not.toContain("a".repeat(601));
  });

  it("resposta vazia → '(sem resposta)'", () => {
    const md = formatReviewMarkdown(input([ok("azul-a"), fail("azul-b", "", ["erro: HTTP 500"]), ok("azul-t")]));
    expect(md).toContain("> (sem resposta)");
  });

  it("caso sem resultado conta como falha 'sem resultado'", () => {
    const md = formatReviewMarkdown(input([ok("azul-a"), ok("azul-t")]));
    expect(md).toContain("- ✗ `azul-b`: Como se vence?");
    expect(md).toContain("**Motivo:** sem resultado");
  });

  it("termina com uma quebra de linha", () => {
    expect(formatReviewMarkdown(input(ALL_OK)).endsWith("\n")).toBe(true);
  });
});

describe("formatReviewMarkdown · caso de conversa", () => {
  it("a falha mostra a pergunta anterior, para dar para entender a continuação", () => {
    const base = input([ok("azul-a"), fail("azul-b", "Não.", ["faltou x"]), ok("azul-t")]);
    const cases = CASES.map((c) => (c.id === "azul-b" ? { ...c, question: "E com 3?", before: [{ question: "Como vence com 2?", answer: "x" }] } : c));
    expect(formatReviewMarkdown({ ...base, cases })).toContain("**Antes:** Como vence com 2?\n\n**Pergunta:** E com 3?");
  });
});
