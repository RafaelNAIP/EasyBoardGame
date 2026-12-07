import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { EmbeddingModel, LanguageModel, ModelMessage, streamText } from "ai";
import { EMBEDDING_MODEL } from "./embeddings";
import type { Config, LlmEffort, LlmProviderId } from "../core/types";
import { providerOfModel } from "../core/providers";

/**
 * PROVIDER ADAPTER: the only file in the app that imports a provider SDK.
 * The model name picks the provider (claude-… Anthropic, gemini-… Google, gpt-… OpenAI, Phase P);
 * a name outside those formats falls back to the configured provider. Route, core and UI don't change.
 */
export function getLanguageModel(llm: Config["llm"], apiKey: string, model: string): LanguageModel {
  // Created per request with that request's key and model (F10). Never reads a key from the environment here.
  switch (providerOfModel(model) ?? llm.provider) {
    case "anthropic":
      return createAnthropic({ apiKey })(model);
    case "google":
      return createGoogleGenerativeAI({ apiKey })(model);
    case "openai":
      // AI SDK 5: the default OpenAI model uses the Responses API.
      return createOpenAI({ apiKey })(model);
  }
}

/** The server's embedding model (Phase R): OpenAI, paid by the server key EMBEDDINGS_API_KEY. */
export function getEmbeddingModel(apiKey: string): EmbeddingModel<string> {
  return createOpenAI({ apiKey }).textEmbeddingModel(EMBEDDING_MODEL);
}

/**
 * Per-provider options to mark a message as a cache point.
 * - Anthropic: explicit cache via cache_control (breakpoint). Everything BEFORE and
 *   INCLUDING the marked message becomes the cached prefix (system prompt + manual).
 * - Google and OpenAI: automatic (implicit) prefix cache: nothing to mark. Keeping the
 *   prompt + manual prefix identical is what makes it hit.
 */
function cacheProviderOptions(provider: LlmProviderId): ModelMessage["providerOptions"] {
  switch (provider) {
    case "anthropic":
      return { anthropic: { cacheControl: { type: "ephemeral" } } };
    case "google":
    case "openai":
      return undefined;
  }
}

/** System message marked as cacheable for the current provider. */
export function cacheableSystemMessage(content: string, provider: LlmProviderId): ModelMessage {
  const providerOptions = cacheProviderOptions(provider);
  return providerOptions ? { role: "system", content, providerOptions } : { role: "system", content };
}

/** Gemini's thinking levels stop at "high": the stronger efforts map to it. */
const GEMINI_THINKING_LEVEL: Record<LlmEffort, "low" | "medium" | "high"> = {
  low: "low",
  medium: "medium",
  high: "high",
  xhigh: "high",
  max: "high",
};

/**
 * Provider-specific generation options, passed to streamText: how much the model thinks.
 * Anthropic `effort`, OpenAI `reasoningEffort`, Gemini `thinkingConfig.thinkingLevel`.
 * Absent = the model's default.
 */
export function generationProviderOptions(
  llm: Pick<Config["llm"], "provider" | "effort">,
): Parameters<typeof streamText>[0]["providerOptions"] {
  if (!llm.effort) return undefined;
  switch (llm.provider) {
    case "anthropic":
      return { anthropic: { effort: llm.effort } };
    case "openai":
      return { openai: { reasoningEffort: llm.effort } };
    case "google":
      return { google: { thinkingConfig: { thinkingLevel: GEMINI_THINKING_LEVEL[llm.effort] } } };
  }
}
