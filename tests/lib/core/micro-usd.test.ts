import { describe, expect, it } from "vitest";
import { MAX_FREE_INPUT_TOKENS, answerCostMicros, ceilMicros, worstCaseMicros } from "@/lib/core/micro-usd";

// Phase G1: money as whole micro-dollars (1 US$ = 1_000_000), always rounded UP: the counters
// may over-count a fraction of a micro-dollar, never under-count.

const HAIKU = "claude-haiku-5-5";

describe("ceilMicros", () => {
  it("converte dólares em micro-dólares inteiros", () => {
    expect(ceilMicros(1.5)).toBe(1_500_000);
    expect(ceilMicros(0)).toBe(0);
  });

  it("arredonda sempre para cima", () => {
    expect(ceilMicros(0.00000049)).toBe(1);
    expect(ceilMicros(0.0000011)).toBe(2);
  });

  it("ruído de ponto flutuante não vira um micro-dólar a mais", () => {
    // 0.001015 * 1e6 = 1015.0000000000001 in IEEE 754
    expect(ceilMicros(0.001015)).toBe(1015);
    expect(ceilMicros(0.000123)).toBe(123);
    expect(ceilMicros(0.29)).toBe(290_000);
  });
});

describe("answerCostMicros", () => {
  it("custo real de uma resposta do Haiku com cache frio", () => {
    const micros = answerCostMicros(HAIKU, {
      inputTokens: 1000,
      outputTokens: 600,
      cacheReadTokens: 0,
      cacheWriteTokens: 48_800,
      reasoningTokens: null,
    });
    // 1000*0.1 + 48800*0.125 + 600*0.5 = 100 + 6100 + 300
    expect(micros).toBe(6500);
  });

  it("fração de micro-dólar sobe para o próximo inteiro", () => {
    const micros = answerCostMicros(HAIKU, {
      inputTokens: 1,
      outputTokens: 1,
      cacheReadTokens: null,
      cacheWriteTokens: null,
      reasoningTokens: null,
    });
    expect(micros).toBe(1); // 0.1 + 0.5 = 0.6
  });

  it("sem custo conhecido (modelo fora da tabela ou tokens não informados) devolve null", () => {
    const usage = { inputTokens: 10, outputTokens: 10, cacheReadTokens: 0, cacheWriteTokens: 0, reasoningTokens: null };
    expect(answerCostMicros("modelo-desconhecido", usage)).toBeNull();
    expect(answerCostMicros(HAIKU, { ...usage, inputTokens: null })).toBeNull();
    expect(answerCostMicros(HAIKU, { ...usage, outputTokens: null })).toBeNull();
  });
});

describe("worstCaseMicros", () => {
  it("cobra o pedido inteiro como escrita de cache mais a saída máxima", () => {
    // 48800*0.125 + 4000*0.5 = 6100 + 2000
    expect(worstCaseMicros(HAIKU, 48_800, 4000)).toBe(8100);
  });

  it("arredonda para cima", () => {
    // 6500*0.125 + 4000*0.5 = 812.5 + 2000
    expect(worstCaseMicros(HAIKU, 6500, 4000)).toBe(2813);
  });

  it("aceita exatamente 100 mil tokens de entrada e falha fechado acima disso", () => {
    expect(MAX_FREE_INPUT_TOKENS).toBe(100_000);
    expect(worstCaseMicros(HAIKU, 100_000, 4000)).toBe(14_500);
    expect(worstCaseMicros(HAIKU, 100_001, 4000)).toBeNull();
  });

  it("falha fechado com modelo desconhecido ou números inválidos", () => {
    expect(worstCaseMicros("modelo-desconhecido", 1000, 1000)).toBeNull();
    expect(worstCaseMicros(HAIKU, -1, 1000)).toBeNull();
    expect(worstCaseMicros(HAIKU, 1000, -1)).toBeNull();
    expect(worstCaseMicros(HAIKU, 1000.5, 1000)).toBeNull();
    expect(worstCaseMicros(HAIKU, Number.NaN, 1000)).toBeNull();
  });
});
