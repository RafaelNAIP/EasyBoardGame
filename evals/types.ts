import type { AnswerMode, GameId } from "../lib/core/types";

/** One earlier question of a conversation case, with the answer the bot is taken to have given. */
export interface EvalTurn {
  question: string;
  answer: string;
}

/** A gabarito question used to evaluate the bot. */
export interface EvalCase {
  id: string;
  gameId: GameId;
  question: string;
  /** Earlier turns of the conversation, oldest first, written in the gabarito (never asked to the bot). */
  before?: EvalTurn[];
  mode: AnswerMode;
  /** "answer" = the rule is in the manual; "not_found" = must answer with the exact phrase. */
  expect: "answer" | "not_found";
  /** Excerpts/facts the answer MUST contain (simple substring check, case-insensitive). */
  mustInclude?: string[];
  /** Things that must NOT appear (known hallucinations). */
  mustNotInclude?: string[];
  /** Language of the question, and so of the answer (Phase L). Default: pt-BR. */
  language?: "pt-BR" | "en";
  /** Section/page that must be cited (e.g. "3"); a list = any of them will do. */
  expectedCitation?: string | string[];
}

export interface EvalResult {
  caseId: string;
  passed: boolean;
  answer: string;
  failures: string[];
  /** Pages cited in (Fonte: …) / (Source: …) that don't exist in the manual. Only when grade() knows the pages. */
  invalidPages?: number[];
  /** Tokens read from the cache: confirms prompt caching is working. */
  cachedInputTokens?: number;
  /** Latency and size of the answer (Phase R), when the run measured them. */
  metrics?: EvalMetrics;
}

/** Measured per case: latency here, the rest from the server's metadata (null = not sent). */
export interface EvalMetrics {
  latencyMs: number;
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  retrievalMode: string | null;
  /** What the SERVER said it used (Phase 10): the report labels model and variant from these. */
  model?: string | null;
  provider?: string | null;
  answerStyle?: string | null;
}
