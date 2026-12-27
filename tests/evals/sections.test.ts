import { describe, expect, it } from "vitest";
import { buildGameCases } from "../../evals/game-cases";
import { grade } from "../../evals/grade";
import { manualSections } from "../../evals/sections";
import type { EvalCase } from "../../evals/types";
import { NOT_FOUND_ANSWER } from "@/lib/core/prompt";

// The prompt allows citing "seção e/ou página": a source with the right section and no page counts.
// Approved by the user on 2026-12-27. A wrong page or a made-up section still fails.

const CLEAN = [
  "## Glossário de símbolos",
  "- **[moeda]**: círculo dourado. (p. 1, 3)",
  "",
  "<!-- p. 1 -->",
  "# Azul — Regras",
  "## Jogo (p. 1)",
  "O mais novo começa.",
  "### 1 • Comprar",
  "Compre 1.",
  "<!-- p. 2 -->",
  "Compre mais 1.",
  "## Fim do Jogo",
  "Acabou.",
  "<!-- p. 3 -->",
  "## Peças, cartas e moedas",
  "Várias.",
].join("\n");

describe("manualSections", () => {
  it("cada seção com as páginas do próprio texto, sem o título do jogo", () => {
    expect(manualSections(CLEAN)).toEqual([
      { name: "Glossário de símbolos", pages: [], glossary: true },
      { name: "Jogo", pages: [1], glossary: false },
      { name: "1 • Comprar", pages: [1, 2], glossary: false },
      { name: "Fim do Jogo", pages: [2], glossary: false },
      { name: "Peças, cartas e moedas", pages: [3], glossary: false },
    ]);
  });

  it("a página do título vale mais que a do marcador anterior", () => {
    expect(manualSections("<!-- p. 2 -->\n## Bilhetes (p. 1)\nTexto.")).toEqual([
      { name: "Bilhetes", pages: [1], glossary: false },
    ]);
  });

  it("marcador logo antes da próxima seção não conta para a anterior; CRLF não atrapalha", () => {
    expect(manualSections("<!-- p. 1 -->\r\n## A\r\nx\r\n\r\n<!-- p. 2 -->\r\n## B\r\ny")).toEqual([
      { name: "A", pages: [1], glossary: false },
      { name: "B", pages: [2], glossary: false },
    ]);
  });
});

describe("grade · seção certa sem a página", () => {
  const sections = manualSections(CLEAN);
  const c = (page: string | string[], id = "azul-x"): EvalCase => ({
    id,
    gameId: "azul",
    question: "?",
    mode: "consulta",
    expect: "answer",
    expectedCitation: page,
  });
  const passes = (page: string | string[], source: string, id?: string) =>
    grade(c(page, id), `Sim. (Fonte: ${source})`, { knownPages: [1, 2, 3], sections }).passed;

  it.each([
    ["1", "Jogo"],
    ["1", "**Jogo**"],
    ["1", "JOGO"],
    ["2", "Jogo → 1 • Comprar"],
    ["2", "Jogo — Comprar"],
    ["2", "Fim do Jogo, nota"],
    ["3", "Peças, cartas e moedas"],
    [["3", "2"], "Fim do Jogo"],
  ])("espera p. %s e cita %s → passa", (page, source) => {
    expect(passes(page, source)).toBe(true);
  });

  it.each([
    ["seção de outra página", "3", "Jogo"],
    ["'Fim do Jogo' não é a seção 'Jogo'", "1", "Fim do Jogo"],
    ["vale a seção mais específica", "2", "Comprar, Jogo"],
    ["seção inventada", "1", "Regras avançadas"],
    ["seção certa com página errada", "1", "Jogo, p. 2"],
    ["seção certa com página errada por extenso", "1", "Jogo, página 2"],
    ["só o nome do jogo", "1", "Azul — Regras"],
  ])("%s → reprova", (_name, page, source) => {
    expect(passes(page, source)).toBe(false);
  });

  it("nome da seção fora de (Fonte: …) não conta", () => {
    expect(grade(c("1"), "Veja a seção Jogo.", { sections }).passed).toBe(false);
  });

  it("glossário vale só para pergunta de ícone", () => {
    expect(passes("3", "Glossário de símbolos", "azul-padrao-icone-moeda")).toBe(true);
    expect(passes("3", "Glossário de símbolos", "azul-padrao-en-icone-moeda")).toBe(true);
    expect(passes("3", "Glossário de símbolos", "azul-icone-moeda")).toBe(true);
    expect(passes("3", "Glossário de símbolos", "azul-moeda")).toBe(false);
  });

  it("não perdoa os outros erros da resposta", () => {
    const r = grade({ ...c("1"), mustInclude: ["novo"] }, "O mais velho. (Fonte: Jogo)", { sections });
    expect(r.failures).toEqual(['faltou: "novo"']);
    const refused = grade(c("1"), `${NOT_FOUND_ANSWER}. (Fonte: Jogo)`, { sections });
    expect(refused.passed).toBe(false);
  });

  it("sem as seções, continua exigindo a página", () => {
    expect(grade(c("1"), "Sim. (Fonte: Jogo)").failures).toEqual(["faltou citar a seção/página 1 em (Fonte: …)"]);
  });
});

describe("buildGameCases", () => {
  it("devolve as seções do manual", () => {
    const metaJson = JSON.stringify({ id: "azul", name: "Azul", manualVersion: "1", language: "pt-BR" });
    expect(buildGameCases({ gameId: "azul", metaJson, cleanMd: CLEAN }).sections).toEqual(manualSections(CLEAN));
  });
});
