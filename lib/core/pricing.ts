import { providerOfModel, type LlmProviderId } from "./providers";

/** Prices in US$ per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  /** Anthropic charges 1.25× the input to write the cache; Google and OpenAI charge the plain input. */
  cacheWrite: number;
}

/**
 * Price table of the models offered on the key panel (Phase M). Single source for the cost of an
 * answer. Anthropic: docs/LIMITES.md (2026-11). Google and OpenAI: PLANO.md, Phase P (2026-12-04).
 */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 },
  "gemini-3.8-flash": { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0.75 },
  "gemini-4-hydrogen": { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 1.5 },
  "gemini-3.1-pro-preview": { input: 2, output: 12, cacheRead: 0.2, cacheWrite: 2 },
  "gpt-6-luna": { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.1 },
  "gpt-6.1-terra": { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1 },
};

/** Token counts of one answer, as the AI SDK reports them. `null` = not reported. */
export interface CostUsage {
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  reasoningTokens: number | null;
}

/**
 * Cost of one answer in US$, or null when the model is not in the table or the provider did not
 * report the tokens (never a made-up number). The providers count tokens differently (AI SDK 5):
 * - Anthropic: inputTokens exclude the cache; read and write come apart.
 * - Google and OpenAI: inputTokens include the cached ones.
 * - Google: thinking tokens come apart from outputTokens and are billed as output.
 */
export function answerCostUsd(model: string, u: CostUsage): number | null {
  const price = Object.hasOwn(MODEL_PRICES, model) ? MODEL_PRICES[model] : undefined;
  if (!price || u.inputTokens === null || u.outputTokens === null) return null;
  const provider = providerOfModel(model);
  const read = u.cacheReadTokens ?? 0;
  const write = u.cacheWriteTokens ?? 0;
  const uncached = provider === "anthropic" ? u.inputTokens : Math.max(0, u.inputTokens - read);
  const output = u.outputTokens + (provider === "google" ? (u.reasoningTokens ?? 0) : 0);
  return (
    (uncached * price.input + read * price.cacheRead + write * price.cacheWrite + output * price.output) / 1e6
  );
}

/**
 * Size of the whole prompt (cached or not), counted the same way for every provider: Anthropic
 * reports the cache apart, Google and OpenAI include it in inputTokens. Phase R compares the
 * retrieval modes by this number. null = not reported.
 */
export function promptTokens(
  provider: LlmProviderId,
  u: Pick<CostUsage, "inputTokens" | "cacheReadTokens" | "cacheWriteTokens">,
): number | null {
  if (u.inputTokens === null) return null;
  if (provider !== "anthropic") return u.inputTokens;
  return u.inputTokens + (u.cacheReadTokens ?? 0) + (u.cacheWriteTokens ?? 0);
}
