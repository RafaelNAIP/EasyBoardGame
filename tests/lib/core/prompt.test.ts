import { describe, expect, it } from "vitest";
import { NOT_FOUND_ANSWER, SYSTEM_PROMPT, buildSystemPrompt } from "@/lib/core/prompt";

describe("prompt", () => {
  it("contém a frase exata de 'não encontrado'", () => {
    expect(NOT_FOUND_ANSWER).toBe("Não encontrei isso no manual");
    expect(SYSTEM_PROMPT).toContain(NOT_FOUND_ANSWER);
  });

  it("é determinístico (pré-requisito do prompt cache)", () => {
    expect(buildSystemPrompt()).toBe(buildSystemPrompt());
  });

  it("menciona os dois modos de resposta", () => {
    expect(SYSTEM_PROMPT).toMatch(/consulta pontual/i);
    expect(SYSTEM_PROMPT).toMatch(/ensina do zero/i);
  });

  it.todo("não contém datas nem placeholders não resolvidos (${...}, {{...}})");
  it.todo("snapshot do prompt — mudanças exigem bump de PROMPT_VERSION");
});
