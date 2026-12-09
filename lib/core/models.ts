import type { LlmProviderId } from "./providers";

/** Prices in US$ per million tokens. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  /** Anthropic charges 1.25× the input to write the cache; Google and OpenAI charge the plain input. */
  cacheWrite: number;
}

export interface ModelEntry {
  id: string;
  provider: LlmProviderId;
  /** Name shown on the key panel. */
  label: string;
  price: ModelPrice;
  /**
   * Approximate cost of a lookup question in US$, measured by hand (docs/LIMITES.md, F9) and shown
   * on the screen; it is NOT computed from `price`. Lookup question with a warm cache on the
   * 6: Siege manual: Haiku ≈ US$ 0.0006, Opus ≈ US$ 0.02, Sonnet about half of Opus. A full
   * lesson costs several times more. Gemini and OpenAI numbers are estimates from the 2026-12-04
   * price table (PLANO.md, Phase P); the evals will replace them with measured ones.
   */
  estimatedCostUsd: number;
}

/**
 * Every model offered on the key panel: the single source for the screen's list, the price of an
 * answer and the server's default. Per provider the order is cheapest first (the first one is
 * that provider's default). Prices — Anthropic: docs/LIMITES.md (2026-11); Google and OpenAI:
 * PLANO.md, Phase P (2026-12-04).
 */
export const MODEL_CATALOG: readonly ModelEntry[] = [
  {
    id: "claude-haiku-5-5",
    provider: "anthropic",
    label: "Haiku 5.5",
    price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 },
    estimatedCostUsd: 0.001,
  },
  {
    id: "claude-sonnet-5-5",
    provider: "anthropic",
    label: "Sonnet 5.5",
    price: { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
    estimatedCostUsd: 0.01,
  },
  {
    id: "claude-opus-5-5",
    provider: "anthropic",
    label: "Opus 5.5",
    price: { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
    estimatedCostUsd: 0.02,
  },
  {
    id: "gemini-3.5-flash-lite",
    provider: "google",
    label: "Gemini 3.5 Flash-Lite",
    price: { input: 0.3, output: 2.5, cacheRead: 0.03, cacheWrite: 0.3 },
    estimatedCostUsd: 0.003,
  },
  {
    id: "gemini-3.8-flash",
    provider: "google",
    label: "Gemini 3.8 Flash",
    price: { input: 0.75, output: 3.75, cacheRead: 0.075, cacheWrite: 0.75 },
    estimatedCostUsd: 0.006,
  },
  {
    id: "gemini-4-hydrogen",
    provider: "google",
    label: "Gemini 4 Hydrogen",
    price: { input: 1.5, output: 7.5, cacheRead: 0.075, cacheWrite: 1.5 },
    estimatedCostUsd: 0.008,
  },
  {
    id: "gemini-3.1-pro-preview",
    provider: "google",
    label: "Gemini 3.1 Pro (preview)",
    price: { input: 2, output: 12, cacheRead: 0.2, cacheWrite: 2 },
    estimatedCostUsd: 0.017,
  },
  {
    id: "gpt-6-luna",
    provider: "openai",
    label: "GPT-6 Luna",
    price: { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.1 },
    estimatedCostUsd: 0.0008,
  },
  {
    id: "gpt-6.1-terra",
    provider: "openai",
    label: "GPT-6.1 Terra",
    price: { input: 1, output: 5, cacheRead: 0.05, cacheWrite: 1 },
    estimatedCostUsd: 0.005,
  },
];

/** Model used when nobody picked one: the screen's and the server's default (F9, docs/LIMITES.md). */
export const DEFAULT_MODEL = "claude-haiku-5-5";

/** The catalog's models of one provider, cheapest first. */
export function modelsOf(provider: LlmProviderId): readonly ModelEntry[] {
  return MODEL_CATALOG.filter((m) => m.provider === provider);
}
