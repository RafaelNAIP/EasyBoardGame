import { DEFAULT_MODEL, modelsOf } from "@/lib/core/models";
import type { LlmProviderId } from "@/lib/core/providers";

/** Model used when the user hasn't picked one: the same one the server defaults to (lib/core/models.ts). */
export { DEFAULT_MODEL };

export interface ModelOption {
  id: string;
  label: string;
  /** Approximate cost of a lookup question in US$, measured by hand (the catalog's estimatedCostUsd).
   *  The screen formats it in the site language. */
  costUsd: number;
}

/** What the picker shows of a provider's models, from the catalog (cheapest first; the first is the default). */
function optionsOf(provider: LlmProviderId): readonly ModelOption[] {
  return modelsOf(provider).map((m) => ({ id: m.id, label: m.label, costUsd: m.estimatedCostUsd }));
}

/** Anthropic's models (Haiku, Sonnet, Opus). */
export const MODEL_OPTIONS: readonly ModelOption[] = optionsOf("anthropic");

/** Phase P: models offered for each provider, cheapest first (the first one is the default). */
export const PROVIDER_MODELS: Readonly<Record<LlmProviderId, readonly ModelOption[]>> = {
  anthropic: MODEL_OPTIONS,
  google: optionsOf("google"),
  openai: optionsOf("openai"),
};

/** Provider names on the key panel: brand names, the same in every language. */
export const PROVIDER_LABELS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: "Anthropic (Claude)",
  google: "Google (Gemini)",
  openai: "OpenAI (GPT)",
};

/** Short names for the provider bar (V3); the radio keeps the full PROVIDER_LABELS name. */
export const PROVIDER_PRODUCTS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: "Claude",
  google: "Gemini",
  openai: "GPT",
};

/** Example formats shown as placeholders (not translatable): the key and a model name. */
export const KEY_PLACEHOLDERS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: "sk-ant-…",
  google: "AIza…",
  openai: "sk-…",
};
export const MODEL_PLACEHOLDERS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: "claude-…",
  google: "gemini-…",
  openai: "gpt-…",
};

/** Each provider's default model: the first (cheapest) of its list. */
export const DEFAULT_MODELS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: PROVIDER_MODELS.anthropic[0]!.id,
  google: PROVIDER_MODELS.google[0]!.id,
  openai: PROVIDER_MODELS.openai[0]!.id,
};
