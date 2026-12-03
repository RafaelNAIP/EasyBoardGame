import { describe, expect, it } from "vitest";
import { loadTutorialPrompt } from "@/lib/server/tutorial-prompt";

// Lê o arquivo de verdade: se alguém quebrar a cerca do docs/PROMPT-CLEAN-MD.md, o teste
// (e o build) acusam, em vez de o site mostrar um prompt vazio ou cortado.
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
