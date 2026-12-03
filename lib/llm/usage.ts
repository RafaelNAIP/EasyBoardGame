import type { LanguageModelUsage, ProviderMetadata } from "ai";

/** Usage metrics for an answer, including what came (or not) from the cache. `null` = the provider didn't report it. */
export interface UsageMetrics {
  inputTokens: number | null;
  outputTokens: number | null;
  /** Tokens read from the cache (~0.1× the input price). > 0 = the prefix was reused. */
  cacheReadTokens: number | null;
  /** Tokens written to the cache (~1.25× the input price). Expected only on a game's 1st question within the TTL. */
  cacheWriteTokens: number | null;
}

/**
 * Extracts the metrics from streamText's `onFinish`.
 * - Cache read: `usage.cachedInputTokens` (common AI SDK field).
 * - Cache write: only Anthropic reports it, in `providerMetadata.anthropic.cacheCreationInputTokens`.
 */
export function usageMetrics(
  usage: LanguageModelUsage,
  providerMetadata: ProviderMetadata | undefined,
): UsageMetrics {
  const write = providerMetadata?.anthropic?.cacheCreationInputTokens;
  return {
    inputTokens: usage.inputTokens ?? null,
    outputTokens: usage.outputTokens ?? null,
    cacheReadTokens: usage.cachedInputTokens ?? null,
    cacheWriteTokens: typeof write === "number" ? write : null,
  };
}
