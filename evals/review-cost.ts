import { MODEL_CATALOG, type ModelPrice } from "../lib/core/models";
import type { EvalCase } from "./types";

export type { ModelPrice };

/**
 * Prices of Anthropic's models, from the catalog (lib/core/models.ts; docs/LIMITES.md, 2026-11).
 * A cache write is 1.25× input; a cache read is 0.1× input on Haiku and 0.05× on Sonnet and Opus.
 * It's an estimate: the real bill is the one in the Anthropic Console.
 */
export const MODEL_PRICES = Object.fromEntries(
  MODEL_CATALOG.filter((m) => m.provider === "anthropic").map((m) => [m.id, m.price]),
) as Record<"claude-haiku-5-5" | "claude-sonnet-5-5" | "claude-opus-5-5", ModelPrice>;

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
