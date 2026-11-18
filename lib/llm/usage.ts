import type { LanguageModelUsage, ProviderMetadata } from "ai";

/** Métricas de uso de uma resposta, com o que veio (ou não) do cache. `null` = provedor não informou. */
export interface UsageMetrics {
  inputTokens: number | null;
  outputTokens: number | null;
  /** Tokens lidos do cache (~0,1× o preço de input). > 0 = o prefixo foi reaproveitado. */
  cacheReadTokens: number | null;
  /** Tokens escritos no cache (~1,25× o preço de input). Esperado só na 1ª pergunta do jogo no TTL. */
  cacheWriteTokens: number | null;
}

/**
 * Extrai as métricas do `onFinish` do streamText.
 * - Leitura de cache: `usage.cachedInputTokens` (campo comum do AI SDK).
 * - Escrita de cache: só a Anthropic informa, em `providerMetadata.anthropic.cacheCreationInputTokens`.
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
