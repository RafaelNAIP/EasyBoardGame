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
