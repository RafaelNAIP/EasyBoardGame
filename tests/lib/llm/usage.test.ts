import { describe, expect, it } from "vitest";
import { usageMetrics } from "@/lib/llm/usage";

const USAGE = { inputTokens: 40, outputTokens: 120, totalTokens: 160 };

describe("usageMetrics", () => {
  it("1ª pergunta do jogo: escrita no cache, sem leitura", () => {
    expect(
      usageMetrics(
        { ...USAGE, cachedInputTokens: 0 },
        { anthropic: { cacheCreationInputTokens: 2300 } },
      ),
    ).toEqual({ inputTokens: 40, outputTokens: 120, cacheReadTokens: 0, cacheWriteTokens: 2300 });
  });

  it("perguntas seguintes: leitura do cache, sem escrita", () => {
    expect(
      usageMetrics(
        { ...USAGE, cachedInputTokens: 2300 },
        { anthropic: { cacheCreationInputTokens: 0 } },
      ),
    ).toEqual({ inputTokens: 40, outputTokens: 120, cacheReadTokens: 2300, cacheWriteTokens: 0 });
  });

  it("leitura e escrita vêm de campos diferentes (não troca um pelo outro)", () => {
    const m = usageMetrics(
      { ...USAGE, cachedInputTokens: 7 },
      { anthropic: { cacheCreationInputTokens: 11 } },
    );
    expect(m.cacheReadTokens).toBe(7);
    expect(m.cacheWriteTokens).toBe(11);
  });

  it("sem informação de cache (outro provedor ou SDK sem o campo) → null, não 0", () => {
    expect(usageMetrics(USAGE, undefined)).toEqual({
      inputTokens: 40,
      outputTokens: 120,
      cacheReadTokens: null,
      cacheWriteTokens: null,
    });
    expect(usageMetrics(USAGE, { openai: { foo: 1 } })).toMatchObject({ cacheWriteTokens: null });
  });

  it("cacheCreationInputTokens nulo ou não numérico → null", () => {
    expect(
      usageMetrics(USAGE, { anthropic: { cacheCreationInputTokens: null } }).cacheWriteTokens,
    ).toBeNull();
    expect(
      usageMetrics(USAGE, { anthropic: { cacheCreationInputTokens: "2300" } }).cacheWriteTokens,
    ).toBeNull();
  });

  it("tokens de entrada/saída ausentes → null", () => {
    expect(
      usageMetrics({ inputTokens: undefined, outputTokens: undefined, totalTokens: undefined }, undefined),
    ).toEqual({ inputTokens: null, outputTokens: null, cacheReadTokens: null, cacheWriteTokens: null });
  });
});
