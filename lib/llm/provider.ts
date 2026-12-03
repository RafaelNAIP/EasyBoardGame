import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import type { LanguageModel, ModelMessage, streamText } from "ai";
import type { Config, LlmProviderId } from "../core/types";
import { NotImplementedError } from "../core/errors";

/**
 * PROVIDER ADAPTER: the only file in the app that imports a provider SDK.
 * Switching LLMs = adding a `case` here + env vars. Route, core and UI don't change.
 */
export function getLanguageModel(llm: Config["llm"], apiKey: string, model: string): LanguageModel {
  switch (llm.provider) {
    case "anthropic":
      // Created per request with that request's key and model (F10). Never reads the key from the environment here.
      return createAnthropic({ apiKey })(model);
    case "openai":
      // TODO: npm i @ai-sdk/openai → `return openai(model);`
      throw new NotImplementedError("provedor openai");
  }
}

/**
 * Per-provider options to mark a message as a cache point.
 * - Anthropic: explicit cache via cache_control (breakpoint). Everything BEFORE and
 *   INCLUDING the marked message becomes the cached prefix (system prompt + manual).
 * - OpenAI: automatic prefix cache: nothing to mark.
 */
function cacheProviderOptions(provider: LlmProviderId): ModelMessage["providerOptions"] {
  switch (provider) {
    case "anthropic":
      return { anthropic: { cacheControl: { type: "ephemeral" } } };
    case "openai":
      return undefined;
  }
}

/** System message marked as cacheable for the current provider. */
export function cacheableSystemMessage(content: string, provider: LlmProviderId): ModelMessage {
  const providerOptions = cacheProviderOptions(provider);
  return providerOptions ? { role: "system", content, providerOptions } : { role: "system", content };
}

/**
 * Provider-specific generation options, passed to streamText.
 * Anthropic: `effort` controls how much the model thinks (and how many output tokens it spends).
 * Absent = the model's default (Opus/Haiku 5.5: medium; Sonnet 5.5: high).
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
