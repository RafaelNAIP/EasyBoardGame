import { describe, expect, it } from "vitest";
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
// makes Claude write the clean.md and the test questions in English, in the format the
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
