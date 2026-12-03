import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel, ModelMessage, streamText } from "ai";
import type { Config, LlmProviderId } from "../core/types";
import { NotImplementedError } from "../core/errors";

/**
 * ADAPTADOR DE PROVEDOR — o único arquivo do app que importa SDK de provedor.
 * Trocar de LLM = adicionar um `case` aqui + env vars. Rota, core e UI não mudam.
 */
export function getLanguageModel(llm: Config["llm"], apiKey: string, model: string): LanguageModel {
  switch (llm.provider) {
    case "anthropic":
      // Criado por requisição com a chave e o modelo dela (F10). Nunca lê a chave do ambiente aqui.
      return createAnthropic({ apiKey })(model);
    case "openai":
      // TODO: npm i @ai-sdk/openai → `return openai(model);`
      throw new NotImplementedError("provedor openai");
  }
}

/**
 * Opções por provedor para marcar uma mensagem como ponto de cache.
 * - Anthropic: cache explícito via cache_control (breakpoint). Tudo ANTES e
 *   INCLUINDO a mensagem marcada vira prefixo cacheado (system prompt + manual).
 * - OpenAI: cache automático por prefixo — nada a marcar.
 */
function cacheProviderOptions(provider: LlmProviderId): ModelMessage["providerOptions"] {
  switch (provider) {
    case "anthropic":
      return { anthropic: { cacheControl: { type: "ephemeral" } } };
    case "openai":
      return undefined;
  }
}

/** Mensagem de sistema marcada como cacheável no provedor atual. */
export function cacheableSystemMessage(content: string, provider: LlmProviderId): ModelMessage {
  const providerOptions = cacheProviderOptions(provider);
  return providerOptions ? { role: "system", content, providerOptions } : { role: "system", content };
}

/**
 * Opções de geração específicas do provedor, passadas ao streamText.
 * Anthropic: `effort` controla quanto o modelo pensa (e quantos tokens de saída gasta).
 * Ausente = padrão do modelo (Opus/Haiku 5.5: medium; Sonnet 5.5: high).
 */
export function generationProviderOptions(
  llm: Pick<Config["llm"], "provider" | "effort">,
): Parameters<typeof streamText>[0]["providerOptions"] {
  switch (llm.provider) {
    case "anthropic":
      return llm.effort ? { anthropic: { effort: llm.effort } } : undefined;
    case "openai":
      return undefined;
  }
}
