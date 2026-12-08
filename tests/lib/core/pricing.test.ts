import { describe, expect, it } from "vitest";
import { MODEL_PRICES, answerCostUsd, promptTokens } from "@/lib/core/pricing";
import { PROVIDER_MODELS } from "@/lib/ui/models";
import { LLM_PROVIDERS } from "@/lib/core/providers";

// Phase M: cost of each answer, from one price table (US$ per million tokens).
// The providers count input tokens differently (AI SDK 5):
// - Anthropic: inputTokens are only the uncached ones; cache read and write come apart.
// - Google and OpenAI: inputTokens include the cached ones (cacheRead is a part of them).
// - Google: thinking tokens come apart from outputTokens (reasoningTokens) and are billed as output.

const usage = (over: Partial<Parameters<typeof answerCostUsd>[1]> = {}) => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: null,
  cacheWriteTokens: null,
  reasoningTokens: null,
  ...over,
});

describe("MODEL_PRICES", () => {
  it("tem preço para todo modelo oferecido no painel", () => {
    for (const p of LLM_PROVIDERS) {
      for (const m of PROVIDER_MODELS[p]) {
        expect(MODEL_PRICES[m.id], m.id).toBeDefined();
      }
    }
  });

  it("preços da Anthropic do LIMITES.md (2026-11)", () => {
    expect(MODEL_PRICES["claude-haiku-5-5"]).toEqual({ input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 });
    expect(MODEL_PRICES["claude-sonnet-5-5"]).toEqual({ input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 });
    expect(MODEL_PRICES["claude-opus-5-5"]).toEqual({ input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 });
  });

  it("preços do Google e da OpenAI da Fase P (2026-12-04); sem sobretaxa de escrita no cache", () => {
    expect(MODEL_PRICES["gemini-3.5-flash-lite"]).toEqual({ input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 });
    expect(MODEL_PRICES["gemini-3.8-flash"]).toEqual({ input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0.75 });
    expect(MODEL_PRICES["gemini-4-hydrogen"]).toEqual({ input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 1.5 });
    expect(MODEL_PRICES["gemini-3.1-pro-preview"]).toEqual({ input: 2, output: 12, cacheRead: 0.2, cacheWrite: 2 });
    expect(MODEL_PRICES["gpt-6-luna"]).toEqual({ input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.1 });
    expect(MODEL_PRICES["gpt-6.1-terra"]).toEqual({ input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1 });
  });
});

describe("answerCostUsd", () => {
  it("Anthropic: entrada sem cache + leitura + escrita + saída, cada uma no seu preço", () => {
    // Opus: 1M input × 4 + 1M read × 0.2 + 1M write × 5 + 1M output × 20 = 29.2
    const cost = answerCostUsd(
      "claude-opus-5-5",
      usage({ inputTokens: 1e6, cacheReadTokens: 1e6, cacheWriteTokens: 1e6, outputTokens: 1e6 }),
    );
    expect(cost).toBeCloseTo(29.2, 10);
  });

  it("Anthropic sem informação de cache: conta só entrada e saída", () => {
    expect(answerCostUsd("claude-haiku-5-5", usage({ inputTokens: 2000, outputTokens: 400 }))).toBeCloseTo(
      (2000 * 0.1 + 400 * 0.5) / 1e6,
      12,
    );
  });

  it("OpenAI: os tokens em cache saem da entrada e entram no preço de leitura", () => {
    // Terra: (10_000 - 8_000) × 1 + 8_000 × 0.05 + 500 × 5 = 2000 + 400 + 2500 = 4900 → /1e6
    const cost = answerCostUsd("gpt-6.1-terra", usage({ inputTokens: 10_000, cacheReadTokens: 8_000, outputTokens: 500 }));
    expect(cost).toBeCloseTo(4900 / 1e6, 12);
  });

  it("Google: o pensamento (reasoningTokens) é cobrado como saída", () => {
    // Flash-Lite: 1000 × 0.3 + (200 + 300) × 2.5 = 300 + 1250 = 1550 → /1e6
    const cost = answerCostUsd(
      "gemini-3.5-flash-lite",
      usage({ inputTokens: 1000, outputTokens: 200, reasoningTokens: 300 }),
    );
    expect(cost).toBeCloseTo(1550 / 1e6, 12);
  });

  it("OpenAI: reasoningTokens já estão dentro de outputTokens (não soma de novo)", () => {
    const cost = answerCostUsd("gpt-6-luna", usage({ inputTokens: 0, outputTokens: 1000, reasoningTokens: 600 }));
    expect(cost).toBeCloseTo((1000 * 0.5) / 1e6, 12);
  });

  it("Anthropic: reasoningTokens também não somam (já estão na saída)", () => {
    const cost = answerCostUsd("claude-haiku-5-5", usage({ outputTokens: 1000, reasoningTokens: 600 }));
    expect(cost).toBeCloseTo((1000 * 0.5) / 1e6, 12);
  });

  it("modelo fora da tabela (o \"Outro\" do painel) → null, nunca um custo inventado", () => {
    expect(answerCostUsd("claude-haiku-4-5", usage({ inputTokens: 1000, outputTokens: 100 }))).toBeNull();
  });

  it("sem tokens de entrada ou de saída informados → null", () => {
    expect(answerCostUsd("claude-haiku-5-5", usage({ inputTokens: null }))).toBeNull();
    expect(answerCostUsd("claude-haiku-5-5", usage({ outputTokens: null }))).toBeNull();
  });

  it("cache maior que a entrada (dado estranho do provedor) não gera custo negativo", () => {
    const cost = answerCostUsd("gpt-6-luna", usage({ inputTokens: 100, cacheReadTokens: 500, outputTokens: 0 }));
    expect(cost).toBeCloseTo((500 * 0.01) / 1e6, 12);
  });

  it("nome herdado do Object.prototype não vira preço", () => {
    expect(answerCostUsd("toString", usage({ inputTokens: 1, outputTokens: 1 }))).toBeNull();
  });
});

// Phase R: the evals compare how much context each mode sends. "Input tokens" here means the
// whole prompt, cached or not, counted the same way for every provider.
describe("promptTokens", () => {
  it("Anthropic: soma os não cacheados, a leitura e a escrita do cache", () => {
    expect(promptTokens("anthropic", { inputTokens: 30, cacheReadTokens: 2300, cacheWriteTokens: 0 })).toBe(2330);
    expect(promptTokens("anthropic", { inputTokens: 30, cacheReadTokens: null, cacheWriteTokens: 2300 })).toBe(2330);
  });

  it("Google e OpenAI: inputTokens já incluem os cacheados", () => {
    expect(promptTokens("openai", { inputTokens: 2330, cacheReadTokens: 2300, cacheWriteTokens: null })).toBe(2330);
    expect(promptTokens("google", { inputTokens: 500, cacheReadTokens: null, cacheWriteTokens: null })).toBe(500);
  });

  it("provedor não informou → null", () => {
    expect(promptTokens("anthropic", { inputTokens: null, cacheReadTokens: 10, cacheWriteTokens: 0 })).toBeNull();
  });
});
