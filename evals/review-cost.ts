import type { EvalCase } from "./types";

/** Price in US$ per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/**
 * Prices as of 2026-11 (docs/LIMITES.md). A cache write is 1.25× input; Haiku's cache read
 * follows the same ratio as Sonnet and Opus (5% of input). It's an estimate: the
 * real bill is the one in the Anthropic Console.
 */
export const MODEL_PRICES = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.005, cacheWrite: 0.125 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
} as const satisfies Record<string, ModelPrice>;

/**
 * Tokens per question, with headroom over what was measured in F9 (docs/LIMITES.md): lookup 480–700,
 * "não encontrei" 160–230, full lesson 5–7 thousand (includes the model's reasoning).
 */
export const REVIEW_TOKENS = {
  inputPerQuestion: 50,
  answerOutput: 1000,
  notFoundOutput: 300,
  lessonOutput: 7000,
};

function outputTokens(c: EvalCase): number {
  if (c.expect === "not_found") return REVIEW_TOKENS.notFoundOutput;
  return c.mode === "ensino" ? REVIEW_TOKENS.lessonOutput : REVIEW_TOKENS.answerOutput;
}

/**
 * Estimated cost of a review, in US$: the manual is written to the cache once and read from it
 * on every question; plus each question's new input and output.
 */
export function estimateReviewCost(manualTokens: number, cases: EvalCase[], price: ModelPrice): number {
  let tokensCost = manualTokens * price.cacheWrite;
  for (const c of cases) {
    tokensCost +=
      manualTokens * price.cacheRead +
      REVIEW_TOKENS.inputPerQuestion * price.input +
      outputTokens(c) * price.output;
  }
  return tokensCost / 1e6;
}

/** "~US$ 0,02"; abaixo de meio centavo, "menos de US$ 0,01". */
export function formatUsd(usd: number): string {
  if (usd < 0.005) return "menos de US$ 0,01";
  return `~US$ ${usd.toFixed(2).replace(".", ",")}`;
}
