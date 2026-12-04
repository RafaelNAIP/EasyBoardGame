/**
 * LLM providers of the "bring your own key" (Phase P). The model name says which provider runs
 * it: claude-… Anthropic, gemini-… Google, gpt-… OpenAI. Shared by the route and the model picker.
 */
export const LLM_PROVIDERS = ["anthropic", "google", "openai"] as const;
export type LlmProviderId = (typeof LLM_PROVIDERS)[number];

/** Prefix + lowercase letters, digits, dots and hyphens (first one a letter or digit), up to 64. */
const MODEL_FORMATS: Record<LlmProviderId, RegExp> = {
  anthropic: /^claude-[a-z0-9][a-z0-9.-]{0,63}$/,
  google: /^gemini-[a-z0-9][a-z0-9.-]{0,63}$/,
  openai: /^gpt-[a-z0-9][a-z0-9.-]{0,63}$/,
};

/** Provider that runs this model, or undefined when the name fits none of the formats. */
export function providerOfModel(name: string): LlmProviderId | undefined {
  return LLM_PROVIDERS.find((p) => MODEL_FORMATS[p].test(name));
}

export function isModelName(name: string): boolean {
  return providerOfModel(name) !== undefined;
}
