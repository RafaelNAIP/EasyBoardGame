import { describe, expect, it } from "vitest";
import {
  estimateReviewCost,
  formatUsd,
  MODEL_PRICES,
  REVIEW_TOKENS,
  type ModelPrice,
} from "../../evals/review-cost";
import type { EvalCase } from "../../evals/types";

// Estimated cost of a review, shown BEFORE spending (A4). Formula:
//   1 write of the manual to the cache
//   + per question: read of the manual from the cache + new input + output estimated by type
// Prices and tokens come from what was measured (docs/LIMITES.md, 2026-11).

const ZERO: ModelPrice = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
const c = (expect: EvalCase["expect"], mode: EvalCase["mode"] = "consulta"): EvalCase => ({
  id: `x-${Math.random()}`,
  gameId: "x",
  question: "?",
  mode,
  expect,
});
const CASES = [c("answer"), c("not_found"), c("answer", "ensino")];

describe("estimateReviewCost", () => {
  it("a escrita do cache conta uma vez só, qualquer que seja o número de perguntas", () => {
    const price = { ...ZERO, cacheWrite: 2 };
    expect(estimateReviewCost(500_000, [], price)).toBeCloseTo(1, 10);
    expect(estimateReviewCost(500_000, CASES, price)).toBeCloseTo(1, 10);
  });

  it("a leitura do manual conta uma vez por pergunta", () => {
    expect(estimateReviewCost(1_000_000, CASES, { ...ZERO, cacheRead: 1 })).toBeCloseTo(3, 10);
  });

  it("entrada nova por pergunta", () => {
    const usd = estimateReviewCost(0, CASES, { ...ZERO, input: 1 });
    expect(usd).toBeGreaterThan(0);
    expect(usd).toBeCloseTo((3 * REVIEW_TOKENS.inputPerQuestion) / 1e6, 10);
  });

  it("saída pelo tipo: consulta, 'não encontrei' e aula do zero", () => {
    const out = estimateReviewCost(0, CASES, { ...ZERO, output: 1 });
    const { answerOutput, notFoundOutput, lessonOutput } = REVIEW_TOKENS;
    expect(out).toBeGreaterThan(0);
    expect(out).toBeCloseTo((answerOutput + notFoundOutput + lessonOutput) / 1e6, 10);
  });

  it("tokens estimados (medidos na F9: consulta até ~700, 'não encontrei' ~230, aula ~5-7 mil)", () => {
    expect(REVIEW_TOKENS).toEqual({
      inputPerQuestion: 50,
      answerOutput: 1000,
      notFoundOutput: 300,
      lessonOutput: 7000,
    });
  });

  it("tudo somado", () => {
    const price: ModelPrice = { input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };
    const manual = 10_000;
    const expected =
      (manual * 4 + 3 * manual * 3 + 3 * 50 * 1 + (1000 + 300 + 7000) * 2) / 1e6;
    expect(estimateReviewCost(manual, CASES, price)).toBeCloseTo(expected, 12);
  });
});

describe("MODEL_PRICES (US$ por milhão de tokens, docs/LIMITES.md)", () => {
  it("Haiku, Sonnet e Opus 5.5", () => {
    expect(MODEL_PRICES).toEqual({
      "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.005, cacheWrite: 0.125 },
      "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
      "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    });
  });

  it("ordem de grandeza: revisão do 6: Siege (46 mil tokens, 44 perguntas) no Haiku fica em centavos", () => {
    const cases = [...Array(30)].map(() => c("answer")).concat([...Array(14)].map(() => c("not_found")));
    const haiku = estimateReviewCost(46_071, cases, MODEL_PRICES["claude-haiku-5-5"]);
    const opus = estimateReviewCost(46_071, cases, MODEL_PRICES["claude-opus-5-5"]);
    expect(haiku).toBeGreaterThan(0.01);
    expect(haiku).toBeLessThan(0.05);
    expect(opus / haiku).toBeGreaterThan(20);
  });
});

describe("formatUsd", () => {
  it.each([
    [0.0234, "~US$ 0,02"],
    [1.5, "~US$ 1,50"],
    [0.005, "~US$ 0,01"],
    [12.345, "~US$ 12,35"],
  ])("%s → %s", (usd, text) => {
    expect(formatUsd(usd)).toBe(text);
  });

  it("abaixo de meio centavo → 'menos de US$ 0,01'", () => {
    expect(formatUsd(0.0049)).toBe("menos de US$ 0,01");
    expect(formatUsd(0)).toBe("menos de US$ 0,01");
  });
});
