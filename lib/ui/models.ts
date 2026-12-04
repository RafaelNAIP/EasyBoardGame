import type { LlmProviderId } from "@/lib/core/providers";

export { isClaudeModelName } from "@/lib/core/model-name";

/** Model used when the user hasn't picked one (same as the server's default, F9). */
export const DEFAULT_MODEL = "claude-haiku-5-5";

export interface ModelOption {
  id: string;
  label: string;
  /** Approximate cost of a lookup question in US$, from the F9 measurements (docs/LIMITES.md).
   *  The screen formats it in the site language. */
  costUsd: number;
}

/**
 * Lookup question with a warm cache on the 6: Siege manual: Haiku ≈ US$ 0.0006,
 * Opus ≈ US$ 0.02, Sonnet about half of Opus. A full lesson costs several times more.
 */
export const MODEL_OPTIONS: readonly ModelOption[] = [
  { id: "claude-haiku-5-5", label: "Haiku 5.5", costUsd: 0.001 },
  { id: "claude-sonnet-5-5", label: "Sonnet 5.5", costUsd: 0.01 },
  { id: "claude-opus-5-5", label: "Opus 5.5", costUsd: 0.02 },
];

/**
 * Phase P: models offered for each provider, cheapest first (the first one is the default).
 * Gemini and OpenAI costs are estimates from the 2026-12-04 price table (PLANO.md, Phase P)
 * for the same lookup question; the evals will replace them with measured numbers.
 */
export const PROVIDER_MODELS: Readonly<Record<LlmProviderId, readonly ModelOption[]>> = {
  anthropic: MODEL_OPTIONS,
  google: [
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", costUsd: 0.003 },
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash", costUsd: 0.006 },
    { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen", costUsd: 0.008 },
    { id: "gemini-3.1-pro-preview", label: "Gemini 3.1 Pro (preview)", costUsd: 0.017 },
  ],
  openai: [
    { id: "gpt-6-luna", label: "GPT-6 Luna", costUsd: 0.0008 },
    { id: "gpt-6.1-terra", label: "GPT-6.1 Terra", costUsd: 0.005 },
  ],
};

/** Provider names on the key panel: brand names, the same in every language. */
export const PROVIDER_LABELS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: "Anthropic (Claude)",
  google: "Google (Gemini)",
  openai: "OpenAI (GPT)",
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
