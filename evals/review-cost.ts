import type { EvalCase } from "./types";

/** Preço em US$ por milhão de tokens. */
export interface ModelPrice {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

/**
 * Preços de 2026-11 (docs/LIMITES.md). A escrita do cache é 1,25× a entrada; a leitura do
 * Haiku segue a mesma proporção do Sonnet e do Opus (5% da entrada). É uma estimativa: a
 * conta de verdade é a do Console da Anthropic.
 */
export const MODEL_PRICES = {
  "claude-haiku-5-5": { input: 0.1, output: 0.5, cacheRead: 0.005, cacheWrite: 0.125 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1, cacheWrite: 2.5 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2, cacheWrite: 5 },
} as const satisfies Record<string, ModelPrice>;

/**
 * Tokens por pergunta, com folga sobre o medido na F9 (docs/LIMITES.md): consulta 480–700,
 * "não encontrei" 160–230, aula do zero 5–7 mil (inclui o raciocínio do modelo).
 */
export const REVIEW_TOKENS = {
  inputPerQuestion: 50,
  answerOutput: 1000,
  notFoundOutput: 300,
  lessonOutput: 7000,
};

function outputTokens(c: EvalCase): number {
  if (c.expect === "not_found") return REVIEW_TOKENS.notFoundOutput;
  return c.mode === "ensino" ? REVIEW_TOKENS.lessonOutput : REVIEW_TOKENS.answerOutput;
}

/**
 * Gasto estimado de uma revisão, em US$: o manual é escrito no cache uma vez e lido do cache
 * a cada pergunta; mais a entrada nova e a saída de cada pergunta.
 */
export function estimateReviewCost(manualTokens: number, cases: EvalCase[], price: ModelPrice): number {
  let tokensCost = manualTokens * price.cacheWrite;
  for (const c of cases) {
    tokensCost +=
      manualTokens * price.cacheRead +
      REVIEW_TOKENS.inputPerQuestion * price.input +
      outputTokens(c) * price.output;
  }
  return tokensCost / 1e6;
}

/** "~US$ 0,02"; abaixo de meio centavo, "menos de US$ 0,01". */
export function formatUsd(usd: number): string {
  if (usd < 0.005) return "menos de US$ 0,01";
  return `~US$ ${usd.toFixed(2).replace(".", ",")}`;
}
