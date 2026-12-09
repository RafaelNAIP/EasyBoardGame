import { MODEL_CATALOG, type ModelPrice } from "./models";
import { providerOfModel, type LlmProviderId } from "./providers";

/**
 * Price table of the models offered on the key panel (Phase M), by model id. Derived from the
 * catalog (lib/core/models.ts): single source for the cost of an answer.
 */
export const MODEL_PRICES: Readonly<Record<string, ModelPrice>> = Object.fromEntries(
  MODEL_CATALOG.map((m) => [m.id, m.price]),
);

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
