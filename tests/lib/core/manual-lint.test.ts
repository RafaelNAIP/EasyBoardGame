import { describe, expect, it } from "vitest";
import { lintManual, type LintReport } from "@/lib/core/manual-lint";
import { MANUAL_LICENSES } from "@/lib/core/types";

// ---------- fixtures ----------

const META = { id: "azul", name: "Azul", manualVersion: "1ª ed.", language: "pt-BR" };

const GLOSSARY = [
  "## Glossário de símbolos",
  "- **[moeda]**: círculo dourado com um $. Recurso para pagar cartas. (p. 1)",
  "- **[PV]**: estrela verde. Pontos de vitória. (p. 2)",
].join("\n");

const BODY = [
  "<!-- p. 1 -->",
  "# Azul — Regras",
  "## 1. Preparação (p. 1)",
  "Cada jogador recebe 3 [moeda].",
  "<!-- p. 2 -->",
  "## 2. Fim de jogo (p. 2)",
  "Vence quem tiver mais [PV].",
].join("\n");

function manual(body = BODY, glossary = GLOSSARY) {
  return `${glossary}\n\n${body}\n`;
}

function lint(cleanMd = manual(), meta: unknown = META, dir = "azul"): LintReport {
  const metaJson = typeof meta === "string" ? meta : JSON.stringify(meta);
  return lintManual({ dir, metaJson, cleanMd });
}

const codes = (r: LintReport) => r.issues.map((i) => i.code);
const errors = (r: LintReport) => r.issues.filter((i) => i.level === "error").map((i) => i.code);
const warnings = (r: LintReport) => r.issues.filter((i) => i.level === "warning").map((i) => i.code);

/** Line number (1-based) of the first `needle` occurrence in the text. */
function lineOf(text: string, needle: string): number {
  return text.split("\n").findIndex((l) => l.includes(needle)) + 1;
}

// ---------- caminho feliz ----------

describe("lintManual · manual válido", () => {
  it("sem problemas, ok = true e estatísticas", () => {
    const r = lint();
    expect(r.issues).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.stats.glossaryEntries).toBe(2);
    expect(r.stats.pages).toEqual([1, 2]);
  });

  it("formato do README (página só nos títulos, sem <!-- p. N -->) também é válido", () => {
    const body = [
      "# Azul — Regras",
      "## 1. Preparação (p. 1)",
      "Cada jogador recebe 3 [moeda].",
      "## 2. Fim de jogo (p. 2)",
      "Vence quem tiver mais [PV].",
    ].join("\n");
    const r = lint(`# Azul\n\n${GLOSSARY}\n\n${body}`);
    expect(r.issues).toEqual([]);
    expect(r.stats.pages).toEqual([1, 2]);
  });

  it("front matter YAML antes do glossário é aceito", () => {
    const r = lint(`---\njogo: "Azul"\npaginas: 2\n---\n\n${manual()}`);
    expect(r.issues).toEqual([]);
  });

  it("estimativa de tokens: ~2,3 caracteres por token (medido no 6: Siege)", () => {
    const filler = "a".repeat(2300 - manual().length - 1);
    const md = manual(`${BODY}\n${filler}`);
    expect(md.length).toBe(2300);
    expect(lint(md).stats.tokensEstimate).toBe(1000);
  });
});

// ---------- meta.json ----------

describe("lintManual · meta.json", () => {
  it("JSON quebrado → meta_invalid_json", () => {
    expect(errors(lint(manual(), "{ id: azul"))).toEqual(["meta_invalid_json"]);
  });

  it("campo obrigatório faltando → meta_invalid, citando o campo", () => {
    const r = lint(manual(), { id: "azul", name: "Azul", language: "pt-BR" });
    expect(errors(r)).toEqual(["meta_invalid"]);
    expect(r.issues[0]!.message).toContain("manualVersion");
  });

  it("id diferente da pasta → meta_id_mismatch", () => {
    const r = lint(manual(), { ...META, id: "azul-2" });
    expect(errors(r)).toEqual(["meta_id_mismatch"]);
    expect(r.issues[0]!.message).toContain("azul-2");
  });

  it("minPlayers maior que maxPlayers → meta_players", () => {
    expect(errors(lint(manual(), { ...META, minPlayers: 5, maxPlayers: 2 }))).toEqual(["meta_players"]);
  });

  it("minPlayers igual a maxPlayers é válido", () => {
    expect(lint(manual(), { ...META, minPlayers: 2, maxPlayers: 2 }).issues).toEqual([]);
  });
});

// ---------- manual publisher and license (A5) ----------
// Decided on 2026-12-03: closed list. "local" = only on the user's own computer; never in the repository.
// In normal use the fields are optional. In publishing mode (`npm run validar -- --publicar`,
// which GitHub Actions runs on every PR) they are required and "local" is rejected.

describe("lintManual · editora e licença", () => {
  const PUB = { ...META, publisher: "Editora Azul", license: "CC-BY-4.0" };
  const publish = (meta: unknown) =>
    lintManual({ dir: "azul", metaJson: JSON.stringify(meta), cleanMd: manual(), publishing: true });

  it("as licenças aceitas", () => {
    expect(MANUAL_LICENSES).toEqual(["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "autorizacao", "local"]);
  });

  it("uso normal: sem editora e sem licença continua válido", () => {
    expect(lint().issues).toEqual([]);
  });

  it.each(MANUAL_LICENSES)("uso normal: licença %s é aceita", (license) => {
    expect(lint(manual(), { ...PUB, license }).issues).toEqual([]);
  });

  it.each(["MIT", "cc-by-4.0", "CC-BY-NC-4.0", "", "livre"])("licença fora da lista (%j) → meta_invalid citando license", (license) => {
    const r = lint(manual(), { ...PUB, license });
    expect(errors(r)).toEqual(["meta_invalid"]);
    expect(r.issues[0]!.message).toContain("license");
  });

  it("editora vazia → meta_invalid citando publisher", () => {
    const r = lint(manual(), { ...PUB, publisher: "" });
    expect(errors(r)).toEqual(["meta_invalid"]);
    expect(r.issues[0]!.message).toContain("publisher");
  });

  it("publicação: editora e licença válidas → sem problemas", () => {
    for (const license of ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "autorizacao"]) {
      expect(publish({ ...PUB, license }).issues).toEqual([]);
    }
  });

  it("publicação: sem editora → meta_publisher_missing", () => {
    const { publisher: _p, ...rest } = PUB;
    const r = publish(rest);
    expect(errors(r)).toEqual(["meta_publisher_missing"]);
    expect(r.ok).toBe(false);
    expect(r.issues[0]!.message).toContain("publisher");
  });

  it("publicação: sem licença → meta_license_missing, mostrando as opções", () => {
    const { license: _l, ...rest } = PUB;
    const r = publish(rest);
    expect(errors(r)).toEqual(["meta_license_missing"]);
    for (const l of ["CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "autorizacao"]) expect(r.issues[0]!.message).toContain(l);
  });

  it("publicação: sem os dois → os dois erros", () => {
    expect(errors(publish(META))).toEqual(["meta_publisher_missing", "meta_license_missing"]);
  });

  it('publicação: licença "local" → meta_license_local (manual sem licença não entra no repositório)', () => {
    const r = publish({ ...PUB, license: "local" });
    expect(errors(r)).toEqual(["meta_license_local"]);
    expect(r.issues[0]!.message).toMatch(/repositório/);
  });

  it("publicação: meta.json inválido → só o erro do meta, sem repetir os de licença", () => {
    expect(errors(publish({ id: "azul" }))).toEqual(["meta_invalid"]);
  });
});

// ---------- glossary ----------

describe("lintManual · glossário", () => {
  it("sem glossário → só glossary_missing (não repete erro para cada marcador)", () => {
    const r = lint(BODY);
    expect(codes(r)).toEqual(["glossary_missing"]);
    expect(r.ok).toBe(false);
  });

  it("glossário depois de uma seção → glossary_not_first", () => {
    const md = `## 0. Introdução\nTexto.\n\n${manual()}`;
    expect(errors(lint(md))).toEqual(["glossary_not_first"]);
  });

  it("glossário depois do primeiro <!-- p. N --> → glossary_not_first", () => {
    const md = `<!-- p. 1 -->\n${GLOSSARY}\n\n${BODY.replace("<!-- p. 1 -->\n", "")}`;
    expect(errors(lint(md))).toEqual(["glossary_not_first"]);
  });

  it("entrada sem negrito → glossary_entry_malformed, com a linha", () => {
    const glossary = GLOSSARY.replace("- **[PV]**: estrela", "- [PV] estrela");
    const md = manual(BODY, glossary);
    const r = lint(md);
    expect(errors(r)).toContain("glossary_entry_malformed");
    const issue = r.issues.find((i) => i.code === "glossary_entry_malformed")!;
    expect(issue.line).toBe(lineOf(md, "- [PV] estrela"));
  });

  it("entrada sem descrição → glossary_entry_malformed", () => {
    const glossary = GLOSSARY.replace(
      "- **[PV]**: estrela verde. Pontos de vitória. (p. 2)",
      "- **[PV]**:",
    );
    expect(errors(lint(manual(BODY, glossary)))).toContain("glossary_entry_malformed");
  });

  it("parágrafo explicativo dentro do glossário é permitido", () => {
    const glossary = GLOSSARY.replace(
      "## Glossário de símbolos",
      "## Glossário de símbolos\n\nFormas: triângulo = amarelo.\n",
    );
    expect(lint(manual(BODY, glossary)).issues).toEqual([]);
  });

  it("mesmo nome definido duas vezes → glossary_duplicate", () => {
    const glossary = `${GLOSSARY}\n- **[moeda]**: outra descrição. Outro sentido. (p. 2)`;
    expect(errors(lint(manual(BODY, glossary)))).toEqual(["glossary_duplicate"]);
  });

  it("stats.entries lista cada entrada com os nomes e as páginas (para as perguntas padrão)", () => {
    const glossary = `${GLOSSARY}\n- **[play]** / **[pausa]**: botões. Cronômetro. (p. 1, 2)`;
    const body = `${BODY}\nToque em [play] e [pausa].`;
    expect(lint(manual(body, glossary)).stats.entries).toEqual([
      { names: ["moeda"], pages: [1] },
      { names: ["PV"], pages: [2] },
      { names: ["play", "pausa"], pages: [1, 2] },
    ]);
  });

  it("uma entrada pode definir vários nomes (vírgula e barra)", () => {
    const glossary = [
      GLOSSARY,
      "- **[dado amarelo]**, **[dado vermelho]**: hexágono da cor do dado. Dado lançado. (p. 1)",
      "- **[play]** / **[pausa]**: botões do cronômetro. (p. 2)",
    ].join("\n");
    const body = `${BODY}\nLance [dado amarelo] e [dado vermelho]. Toque em [play] e depois em [pausa].`;
    const r = lint(manual(body, glossary));
    expect(r.issues).toEqual([]);
    expect(r.stats.glossaryEntries).toBe(6);
  });

  it("entrada nunca usada no texto → aviso glossary_unused (não bloqueia)", () => {
    const glossary = `${GLOSSARY}\n- **[carta]**: retângulo azul. Carta de ação. (p. 1)`;
    const r = lint(manual(BODY, glossary));
    expect(warnings(r)).toEqual(["glossary_unused"]);
    expect(errors(r)).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.issues[0]!.message).toContain("[carta]");
  });

  it("uso só dentro do glossário não conta como uso", () => {
    // [carta] only appears in [baralho]'s description; neither is in the text.
    const glossary = [
      GLOSSARY,
      "- **[carta]**: retângulo azul. Carta de ação. (p. 1)",
      "- **[baralho]**: pilha de [carta]. Compra. (p. 1)",
    ].join("\n");
    const r = lint(manual(BODY, glossary));
    expect(warnings(r)).toEqual(["glossary_unused", "glossary_unused"]);
    expect(r.issues.map((i) => i.message).join(" ")).toContain("[carta]");
  });

  it("página do glossário que não existe no manual → glossary_page_unknown", () => {
    const glossary = GLOSSARY.replace("Pontos de vitória. (p. 2)", "Pontos de vitória. (p. 2, 9)");
    const r = lint(manual(BODY, glossary));
    expect(errors(r)).toEqual(["glossary_page_unknown"]);
    expect(r.issues[0]!.message).toContain("9");
  });

  it("entrada sem página num manual com páginas → aviso glossary_entry_no_page", () => {
    const glossary = GLOSSARY.replace("Pontos de vitória. (p. 2)", "Pontos de vitória.");
    expect(warnings(lint(manual(BODY, glossary)))).toEqual(["glossary_entry_no_page"]);
  });
});

// ---------- marcadores no texto ----------

describe("lintManual · marcadores", () => {
  it("marcador fora do glossário → marker_undefined com a linha", () => {
    const body = `${BODY}\nPague 2 [dinheiro].`;
    const md = manual(body);
    const r = lint(md);
    expect(codes(r)).toEqual(["marker_undefined"]);
    expect(r.issues[0]!.line).toBe(lineOf(md, "[dinheiro]"));
    expect(r.issues[0]!.message).toContain("[dinheiro]");
  });

  it("variação de um nome do glossário ([moedas]) → marker_undefined", () => {
    expect(codes(lint(manual(`${BODY}\nGanhe 2 [moedas].`)))).toEqual(["marker_undefined"]);
  });

  it("marcador indefinido dentro da descrição do glossário também é erro", () => {
    const glossary = GLOSSARY.replace("Pontos de vitória.", "Pontos de vitória, como [estrela].");
    expect(errors(lint(manual(BODY, glossary)))).toEqual(["marker_undefined"]);
  });

  it("um erro por ocorrência", () => {
    expect(codes(lint(manual(`${BODY}\n[x1] e [x1].\n[x2]`)))).toEqual([
      "marker_undefined",
      "marker_undefined",
      "marker_undefined",
    ]);
  });

  it("marcadores colados ([a][a]) contam os dois", () => {
    const r = lint(manual(`${BODY}\nSofra [moeda][moeda].`));
    expect(r.issues).toEqual([]);
  });

  it("links Markdown, caixas de seleção e blocos de código não são marcadores", () => {
    const body = [
      BODY,
      "Veja [o site](https://exemplo.com).",
      "- [ ] tarefa",
      "```",
      "[qualquer coisa]",
      "```",
    ].join("\n");
    expect(lint(manual(body)).issues).toEqual([]);
  });

  it.each(["[⚠]", "[◆]", "[🛡]", "[⬇ laranja]", "[ícone Vertical ⤢]", "[123]"])(
    "%s (símbolo em vez de nome) → só marker_symbol",
    (marker) => {
      expect(codes(lint(manual(`${BODY}\nUse ${marker}.`)))).toEqual(["marker_symbol"]);
    },
  );

  it("nome com símbolo no glossário também é marker_symbol", () => {
    const glossary = `${GLOSSARY}\n- **[🛡]**: escudo. Proteção. (p. 1)`;
    const r = lint(manual(`${BODY}\nTem [🛡].`, glossary));
    expect(errors(r)).toContain("marker_symbol");
  });

  it("nomes com +, hífen, barra e acento são permitidos", () => {
    const glossary = [
      GLOSSARY,
      "- **[+1 movimento]**: triângulo branco com !. Custo extra. (p. 1)",
      "- **[pré-jogo/setup]**: seta. Fase inicial. (p. 1)",
    ].join("\n");
    const body = `${BODY}\nGaste [+1 movimento] no [pré-jogo/setup].`;
    expect(lint(manual(body, glossary)).issues).toEqual([]);
  });

  it.each(["[ícone]", "[icone]", "[Ícone]", "[símbolo]", "[simbolo]"])(
    "%s genérico → marker_generic",
    (marker) => {
      expect(codes(lint(manual(`${BODY}\nPague 1 ${marker}.`)))).toEqual(["marker_generic"]);
    },
  );

  it.each([
    "[Imagem: mapa do cenário com setas.]",
    "[Observação: parte do quadro está encoberta.]",
    "[Nota do tradutor: termo original em inglês]",
  ])("nota entre colchetes %s → só marker_note, sugerindo 'Figura:'", (note) => {
    const md = manual(`${BODY}\n${note}`);
    const r = lint(md);
    expect(codes(r)).toEqual(["marker_note"]);
    expect(r.issues[0]!.message).toContain("Figura:");
    expect(r.issues[0]!.line).toBe(lineOf(md, note));
  });

  it("dois-pontos sem rótulo antes não é nota: [moeda:2] continua marcador indefinido", () => {
    expect(codes(lint(manual(`${BODY}\nGanhe [moeda:2].`)))).toEqual(["marker_undefined"]);
  });

  it("[ilegível: p. 2] sobrando → illegible", () => {
    const md = manual(`${BODY}\n[ilegível: p. 2]`);
    const r = lint(md);
    expect(codes(r)).toEqual(["illegible"]);
    expect(r.issues[0]!.line).toBe(lineOf(md, "[ilegível"));
  });
});

// ---------- pages ----------

describe("lintManual · páginas", () => {
  const withPages = (...pages: number[]) =>
    manual(
      pages
        .map((p, i) => `<!-- p. ${p} -->\n## ${i + 1}. Seção\nTexto com [moeda] e [PV].`)
        .join("\n"),
    );

  it("página repetida → page_order", () => {
    expect(errors(lint(withPages(1, 2, 2)))).toEqual(["page_order"]);
  });

  it("página voltando → page_order, com a linha", () => {
    const md = withPages(1, 3, 2);
    const r = lint(md);
    expect(errors(r)).toEqual(["page_order"]);
    expect(r.issues.find((i) => i.code === "page_order")!.line).toBe(lineOf(md, "<!-- p. 2 -->"));
  });

  it("página pulada → aviso page_skipped (capa e propaganda ficam de fora)", () => {
    const r = lint(withPages(1, 2, 5));
    expect(warnings(r)).toEqual(["page_skipped"]);
    expect(r.ok).toBe(true);
    expect(r.issues[0]!.message).toContain("3");
  });

  it("manual sem nenhuma página → aviso pages_missing", () => {
    const body = "# Azul\n## 1. Preparação\nCada jogador recebe 3 [moeda] e [PV].";
    const glossary = GLOSSARY.replace(" (p. 1)", "").replace(" (p. 2)", "");
    const r = lint(manual(body, glossary));
    expect(codes(r)).toEqual(["pages_missing"]);
    expect(r.ok).toBe(true);
    expect(r.stats.pages).toEqual([]);
  });
});

// Phase L: English contributors write the glossary heading and the illegible note in English.
describe("lintManual · manual preparado em inglês", () => {
  it("'## Symbol glossary' vale como glossário", () => {
    const r = lint(manual(BODY, GLOSSARY.replace("## Glossário de símbolos", "## Symbol glossary")));
    expect(errors(r)).toEqual([]);
    expect(r.stats.entries.map((e) => e.names[0])).toEqual(["moeda", "PV"]);
  });

  it("[illegible: p. 2] sobrando → illegible", () => {
    const r = lint(manual(BODY.replace("Vence quem", "[illegible: p. 2] Vence quem")));
    expect(codes(r)).toEqual(["illegible"]);
  });
});
