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

// F8: every clean.md starts with a symbol glossary, and icons appear in the text as [name].
// The model must read those markers through the glossary, never guess what they mean.
describe("prompt · símbolos do glossário (F8)", () => {
  const section = () => {
    const start = SYSTEM_PROMPT.indexOf("# Símbolos do manual");
    const end = SYSTEM_PROMPT.indexOf("\n# ", start + 1);
    return start === -1 ? "" : SYSTEM_PROMPT.slice(start, end === -1 ? undefined : end);
  };

  it("tem uma seção sobre os símbolos, antes dos modos de resposta", () => {
    expect(section()).not.toBe("");
    expect(SYSTEM_PROMPT.indexOf("# Símbolos do manual")).toBeLessThan(
      SYSTEM_PROMPT.indexOf("# Dois modos de resposta"),
    );
  });

  it("explica que [nome] é um ícone definido no glossário, nos dois títulos que o validador aceita", () => {
    expect(section()).toContain("[nome]");
    expect(section()).toContain("Glossário de símbolos");
    expect(section()).toContain("Symbol glossary");
  });

  it("manda dizer como o ícone é, para a pessoa achá-lo na mesa", () => {
    expect(section()).toMatch(/descrição visual/i);
    expect(section()).toMatch(/ao mencionar um ícone na resposta, use o marcador e diga .*como ele é/i);
  });

  it("reconhece o ícone quando a pessoa descreve o desenho em vez de dar o nome", () => {
    expect(section()).toMatch(/descrev\w+ o desenho/i);
  });

  it("proíbe adivinhar o sentido de um marcador que não está no glossário", () => {
    expect(section()).toMatch(/não estiver no glossário/i);
    expect(section()).toMatch(/não (adivinhe|deduza)/i);
  });

  it("a página do glossário vale como fonte da citação", () => {
    expect(section()).toMatch(/cite .*glossário/i);
  });

  it("nova versão do prompt", () => {
    expect(PROMPT_VERSION).not.toBe("2026-12-04.1");
  });
});

// Phase R: in RAG mode the <manual> block holds only the most relevant excerpts. In the first real
// eval (2026-12-08, Siege) the model answered a "not in the manual" question with "not in the
// excerpts I have" plus unrelated camera rules, instead of the exact not-found phrase. One static
// prompt serves both modes (cache), so it has to say what to do when the block is partial.
describe("prompt · manual em trechos (RAG, Fase R)", () => {
  const section = () => {
    const start = SYSTEM_PROMPT.indexOf("# Fonte única de verdade");
    const end = SYSTEM_PROMPT.indexOf("\n# ", start + 1);
    return start === -1 ? "" : SYSTEM_PROMPT.slice(start, end === -1 ? undefined : end);
  };
  const notFound = () => {
    const start = SYSTEM_PROMPT.indexOf("# Quando não estiver no manual");
    const end = SYSTEM_PROMPT.indexOf("\n# ", start + 1);
    return start === -1 ? "" : SYSTEM_PROMPT.slice(start, end === -1 ? undefined : end);
  };

  it("avisa que o bloco pode trazer só os trechos mais relevantes, e que isso conta como o manual", () => {
    expect(section()).toMatch(/manual inteiro ou só os trechos mais relevantes/i);
    expect(section()).toMatch(/trate o que (está|vier) .* como o manual/i);
  });

  it("regra fora do bloco → frase-padrão, mesmo quando o bloco tem só trechos", () => {
    expect(notFound()).toMatch(/não estiver no bloco <manual>, mesmo que ele traga só trechos/i);
  });

  it("proíbe falar em trechos, contexto ou bloco na resposta (a pessoa só conhece o manual)", () => {
    expect(SYSTEM_PROMPT).toMatch(/nunca fale em "trechos", "contexto" ou "bloco"/i);
  });

  it("depois da frase-padrão, não explica regras vizinhas", () => {
    expect(notFound()).toMatch(/não explique regras de assuntos vizinhos/i);
  });

  it("nova versão do prompt (Fase R)", () => {
    expect(PROMPT_VERSION).not.toBe("2026-12-04.2");
  });
});
