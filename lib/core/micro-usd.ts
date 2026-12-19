import { MODEL_PRICES, answerCostUsd, type CostUsage } from "./pricing";

/** Money of the free tier is counted in whole micro-dollars (1 US$ = 1_000_000), always rounded UP. */

/** Beyond this prompt size Haiku 5.5 bills 5x more, so the free tier refuses the request. */
export const MAX_FREE_INPUT_TOKENS = 100_000;

/**
 * Rounds a micro-dollar amount up to the next integer. The 12-digit precision step drops the
 * floating-point noise first (0.001015 * 1e6 is 1015.0000000000001), so a clean 1015 stays 1015.
 */
function ceilNoNoise(x: number): number {
  return Math.ceil(Number(x.toPrecision(12)));
}

/** US$ to whole micro-dollars, rounded up. */
export function ceilMicros(usd: number): number {
  return ceilNoNoise(usd * 1e6);
}

/** Real cost of an answer in micro-dollars, or null when no cost is known (the reservation stays). */
export function answerCostMicros(model: string, usage: CostUsage): number | null {
  const usd = answerCostUsd(model, usage);
  return usd === null ? null : ceilMicros(usd);
}

/**
 * Worst-case cost of one request, reserved before calling the model: the whole input billed as a
 * cache write plus the full output. null (fail closed: do not serve on the free tier) when the
 * model has no price, the numbers are not non-negative integers, or the input passes 100k tokens.
 */
export function worstCaseMicros(model: string, maxInputTokens: number, maxOutputTokens: number): number | null {
  const price = Object.hasOwn(MODEL_PRICES, model) ? MODEL_PRICES[model] : undefined;
  if (!price) return null;
  if (!Number.isSafeInteger(maxInputTokens) || maxInputTokens < 0) return null;
  if (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 0) return null;
  if (maxInputTokens > MAX_FREE_INPUT_TOKENS) return null;
  // US$ per million tokens equals micro-dollars per token, so no division is needed.
  return ceilNoNoise(maxInputTokens * price.cacheWrite + maxOutputTokens * price.output);
}
