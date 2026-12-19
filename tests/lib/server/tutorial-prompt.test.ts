import { describe, expect, it } from "vitest";
import { lintManual } from "@/lib/core/manual-lint";
import { GameMetaSchema } from "@/lib/core/schemas";
import { MANUAL_LICENSES } from "@/lib/core/types";
import { loadTutorialPrompt } from "@/lib/server/tutorial-prompt";

// Reads the real file: if someone breaks the fence in docs/PROMPT-CLEAN-MD.md, the test
// (and the build) flag it, instead of the site showing an empty or truncated prompt.
describe("loadTutorialPrompt (docs/PROMPT-CLEAN-MD.md real)", () => {
  it("começa no início do prompt e termina na última regra do gabarito", async () => {
    const prompt = await loadTutorialPrompt();
    expect(prompt.startsWith("Você vai transformar o manual de regras")).toBe(true);
    expect(prompt.endsWith("- pelo menos 1/3 dos casos precisa ser `not_found`.")).toBe(true);
  });

  it("traz todas as etapas e nada de fora do bloco", async () => {
    const prompt = await loadTutorialPrompt();
    for (let n = 1; n <= 6; n++) expect(prompt).toContain(`## Etapa ${n}`);
    expect(prompt).not.toContain("````");
    expect(prompt).not.toContain("Depois de receber os arquivos");
    expect(prompt).not.toContain("\r");
  });
});

// Phase L: the English tutorial shows the English prompt (docs/PROMPT-CLEAN-MD.en.md), which
// makes the AI write the clean.md and the test questions in English, in the format the
// validator and the review accept.
describe("loadTutorialPrompt · em inglês (docs/PROMPT-CLEAN-MD.en.md real)", () => {
  it("começa e termina no prompt em inglês, com as 6 etapas", async () => {
    const prompt = await loadTutorialPrompt("en");
    expect(prompt.startsWith("You are going to turn a board game rulebook")).toBe(true);
    expect(prompt.endsWith("- at least 1/3 of the cases must be `not_found`.")).toBe(true);
    for (let n = 1; n <= 6; n++) expect(prompt).toContain(`## Stage ${n}`);
    expect(prompt).not.toContain("````");
    expect(prompt).not.toContain("After you get the files");
    expect(prompt).not.toContain("\r");
  });

  it("pede o que o validador e a revisão entendem", async () => {
    const prompt = await loadTutorialPrompt("en");
    expect(prompt).toContain("## Symbol glossary");
    expect(prompt).toContain("<!-- p. N -->");
    expect(prompt).toContain('"language": "en"');
    expect(prompt).toContain('"mode": "consulta"');
    expect(prompt).toContain("[illegible: p. N]");
  });

  it("português continua o padrão; idioma desconhecido → português", async () => {
    const pt = await loadTutorialPrompt();
    expect(await loadTutorialPrompt("pt-BR")).toBe(pt);
    expect(await loadTutorialPrompt("fr")).toBe(pt);
    expect(pt.startsWith("Você vai transformar o manual de regras")).toBe(true);
  });
});

// What the first test with another AI showed (Dixit in Gemini, 2026-12-19): a game without icons, a
// meta.json without publisher and license, notes about contradictions that weren't there, and test
// questions that failed right answers.
describe.each([
  {
    locale: "pt-BR",
    glossary: "## Glossário de símbolos",
    noIcons: "Este manual não usa ícones de regra.",
    figure: "Figura:",
    denial: '"não"',
  },
  {
    locale: "en",
    glossary: "## Symbol glossary",
    noIcons: "This rulebook has no rules icons.",
    figure: "Figure:",
    denial: '"no"',
  },
])("loadTutorialPrompt · serve para qualquer IA e jogo ($locale)", ({ locale, glossary, noIcons, figure, denial }) => {
  const metaOf = (prompt: string) => {
    const blocks = [...prompt.matchAll(/```json\n([\s\S]*?)\n```/g)].map((m) => JSON.parse(m[1]!));
    return blocks.find((b) => "manualVersion" in b);
  };

  it("não cita uma IA específica", async () => {
    expect(await loadTutorialPrompt(locale)).not.toMatch(/claude|gemini|chatgpt/i);
  });

  it("o meta.json de exemplo é aceito pelo site e traz editora e licença", async () => {
    const meta = GameMetaSchema.parse(metaOf(await loadTutorialPrompt(locale)));
    expect(meta.publisher).toBeTruthy();
    expect(meta.license).toBe("local");
  });

  it("explica todas as licenças aceitas", async () => {
    const prompt = await loadTutorialPrompt(locale);
    for (const license of MANUAL_LICENSES) expect(prompt).toContain(`\`${license}\``);
  });

  it("jogo sem ícones: a frase pedida no glossário passa no validador", async () => {
    const prompt = await loadTutorialPrompt(locale);
    expect(prompt).toContain(noIcons);
    const meta = metaOf(prompt);
    const cleanMd = `${glossary}\n${noIcons}\n\n<!-- p. 1 -->\n# Jogo\n\n## Turno (p. 1)\nCompre uma carta.\n`;
    const lint = lintManual({ dir: meta.id, metaJson: JSON.stringify(meta), cleanMd });
    expect(lint.issues).toEqual([]);
  });

  it("orienta sobre figuras, contradições e palavras do mustInclude", async () => {
    const prompt = await loadTutorialPrompt(locale);
    expect(prompt.split(figure).length).toBeGreaterThan(3);
    expect(prompt).toMatch(/manual se contradiz|rulebook contradicts itself/);
    expect(prompt).toContain(denial);
  });
});

// Coup, 2026-12-19: after both approvals, the AI refused to hand over the files because it could
// not compare them word by word with the PDF, and it had turned words of the text into markers.
describe.each([
  {
    locale: "pt-BR",
    stage4: "## Etapa 4",
    stage5: "## Etapa 5",
    deliver: "Entregue sempre os três arquivos",
    readable: "consegue ver as páginas",
    words: "Palavras do texto ficam como estão",
    unnumbered: "contando a capa como p. 1",
  },
  {
    locale: "en",
    stage4: "## Stage 4",
    stage5: "## Stage 5",
    deliver: "Always deliver the three files",
    readable: "can see the pages",
    words: "Words in the text stay as they are",
    unnumbered: "counting the cover as p. 1",
  },
])("loadTutorialPrompt · não trava na conferência ($locale)", ({ locale, stage4, stage5, deliver, readable, words, unnumbered }) => {
  it("avisa no começo se não consegue ver as páginas", async () => {
    const prompt = await loadTutorialPrompt(locale);
    expect(prompt.indexOf(readable)).toBeGreaterThan(0);
    expect(prompt.indexOf(readable)).toBeLessThan(prompt.search(/## (Etapa|Stage) 2/));
  });

  it("na etapa 4, entrega os arquivos mesmo com dúvida, sem exigir comparação palavra por palavra", async () => {
    const prompt = await loadTutorialPrompt(locale);
    const check = prompt.slice(prompt.indexOf(stage4), prompt.indexOf(stage5));
    expect(check).toContain(deliver);
    expect(check).not.toMatch(/palavra por palavra|word for word/);
  });

  it("o marcador troca o desenho do ícone, não as palavras do texto", async () => {
    expect(await loadTutorialPrompt(locale)).toContain(words);
  });

  it("manual sem número impresso: usa a página do PDF, contando a capa", async () => {
    expect(await loadTutorialPrompt(locale)).toContain(unnumbered);
  });
});
