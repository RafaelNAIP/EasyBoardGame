import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, MODEL_OPTIONS, isClaudeModelName } from "@/lib/ui/models";

// Model picker (F10): with their own key the user picks any Claude model. The list shows
// Haiku, Sonnet and Opus with the approximate cost of a lookup question (F9 numbers,
// docs/LIMITES.md); a free field takes any other name.

describe("lista de modelos", () => {
  it("Haiku, Sonnet e Opus 5.5, nessa ordem, com o Haiku (padrão) primeiro", () => {
    expect(MODEL_OPTIONS.map((m) => m.id)).toEqual([
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-opus-5-5",
    ]);
    expect(MODEL_OPTIONS[0]!.id).toBe(DEFAULT_MODEL);
  });

  it("cada opção tem nome e custo aproximado por pergunta", () => {
    expect(MODEL_OPTIONS.map((m) => [m.label, m.cost])).toEqual([
      ["Haiku 5.5", "~US$ 0,001 por pergunta"],
      ["Sonnet 5.5", "~US$ 0,01 por pergunta"],
      ["Opus 5.5", "~US$ 0,02 por pergunta"],
    ]);
  });

  it("todos os ids passam no formato que o servidor aceita", () => {
    expect(MODEL_OPTIONS).toHaveLength(3);
    for (const m of MODEL_OPTIONS) expect(isClaudeModelName(m.id)).toBe(true);
  });
});

describe("isClaudeModelName (o mesmo formato da rota)", () => {
  it.each(["claude-haiku-5-5", "claude-3-5-sonnet-20241022", "claude-x.1"])("aceita %s", (name) => {
    expect(isClaudeModelName(name)).toBe(true);
  });

  it.each([
    ["vazio", ""],
    ["outro provedor", "gpt-5"],
    ["maiúscula", "claude-Opus"],
    ["espaço", "claude opus"],
    ["só o prefixo", "claude-"],
    ["texto antes", "x-claude-opus"],
    ["começa com ponto", "claude-.x"],
    ["começa com hífen", "claude--x"],
    ["longo demais", `claude-${"a".repeat(65)}`],
  ])("recusa %s", (_name, value) => {
    expect(isClaudeModelName(value)).toBe(false);
  });
});
