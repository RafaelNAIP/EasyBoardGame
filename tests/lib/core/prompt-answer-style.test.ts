import { describe, expect, it } from "vitest";
import { ANSWER_STYLES, PROMPT_VERSION, SYSTEM_PROMPT, buildSystemPrompt, promptVersion } from "@/lib/core/prompt";

// Phase X, experiment 001 (docs/experiments/001-resposta-curta-primeiro.md): the short_first variant
// changes ONLY the "consulta pontual" mode. Everything else (source rules, not-found phrase,
// symbols, teaching mode) must stay byte for byte the same, or the experiment measures two changes.
const consulta = (p: string) => {
  const start = p.indexOf('## Modo "consulta pontual"');
  const end = p.indexOf('## Modo "ensina do zero"');
  return { before: p.slice(0, start), section: p.slice(start, end), after: p.slice(end) };
};

describe("buildSystemPrompt · variantes do experimento 001", () => {
  it("as variantes são control e short_first", () => {
    expect(ANSWER_STYLES).toEqual(["control", "short_first"]);
  });

  it("control (e o padrão) é exatamente o prompt de hoje", () => {
    expect(buildSystemPrompt()).toBe(SYSTEM_PROMPT);
    expect(buildSystemPrompt("control")).toBe(SYSTEM_PROMPT);
  });

  it("short_first muda só a seção da consulta pontual", () => {
    const a = consulta(buildSystemPrompt("control"));
    const b = consulta(buildSystemPrompt("short_first"));
    expect(b.before).toBe(a.before);
    expect(b.after).toBe(a.after);
    expect(b.section).not.toBe(a.section);
  });

  it("short_first: uma frase com a fonte, exceção só se mudar a resposta, e oferece os detalhes", () => {
    const s = consulta(buildSystemPrompt("short_first")).section;
    expect(s).toMatch(/responda em uma frase, com a citação/i);
    expect(s).toMatch(/só se mudar a resposta/i);
    expect(s).toMatch(/ofereça os detalhes em uma linha curta/i);
    expect(s).not.toMatch(/dois parágrafos/i);
  });

  it("é determinístico por variante (cada uma tem o próprio cache)", () => {
    expect(buildSystemPrompt("short_first")).toBe(buildSystemPrompt("short_first"));
  });

  it("cada variante tem a própria versão; control mantém a de hoje", () => {
    expect(promptVersion("control")).toBe(PROMPT_VERSION);
    expect(promptVersion("short_first")).toBe(`${PROMPT_VERSION}+short_first`);
  });
});
