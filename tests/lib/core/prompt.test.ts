import { describe, expect, it } from "vitest";
import {
  NOT_FOUND_ANSWER,
  NOT_FOUND_ANSWERS,
  PROMPT_VERSION,
  SYSTEM_PROMPT,
  buildSystemPrompt,
} from "@/lib/core/prompt";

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

// Phase L: the bot answers in the language of the question (not the site's, not the manual's).
// A single static prompt (cache); the "not found" phrase and the citation tag exist in both languages.
describe("prompt · idioma da pergunta (Fase L)", () => {
  it("frase de 'não encontrado' em português e em inglês", () => {
    expect(NOT_FOUND_ANSWERS).toEqual({
      "pt-BR": "Não encontrei isso no manual",
      en: "I couldn't find this in the rulebook",
    });
    expect(NOT_FOUND_ANSWER).toBe(NOT_FOUND_ANSWERS["pt-BR"]);
    for (const phrase of Object.values(NOT_FOUND_ANSWERS)) expect(SYSTEM_PROMPT).toContain(phrase);
  });

  it("citação com (Fonte: …) em português e (Source: …) em inglês", () => {
    expect(SYSTEM_PROMPT).toContain("(Fonte: <");
    expect(SYSTEM_PROMPT).toContain("(Source: <");
  });

  it("manda responder no idioma da pergunta, e não mais sempre em português", () => {
    expect(SYSTEM_PROMPT).toMatch(/mesmo idioma da (última )?pergunta/i);
    expect(SYSTEM_PROMPT).not.toMatch(/Responda em português do Brasil, mesmo que/);
  });

  it("reconhece o modo 'ensina do zero' também em inglês", () => {
    expect(SYSTEM_PROMPT).toMatch(/teach me (how )?to play/i);
  });

  it("mudou de versão (o cache e os evals sabem que o prompt é outro)", () => {
    expect(PROMPT_VERSION).not.toBe("2026-11-09.1");
  });
});
