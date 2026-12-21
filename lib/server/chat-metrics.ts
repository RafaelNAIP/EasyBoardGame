import {
  APICallError,
  type FinishReason,
  type ProviderMetadata,
  type TextStreamPart,
  type ToolSet,
} from "ai";
import type { LlmProviderId, RetrievalMode } from "../core/types";
import type { AnswerStyle } from "../core/prompt";
import { answerCostUsd, promptTokens } from "../core/pricing";
import { friendlyErrorKind } from "../llm/errors";
import { usageMetrics, type UsageMetrics } from "../llm/usage";
import type { GenerationRecord } from "./llm-telemetry";

/**
 * Measurements of one answer, sent to the browser in the metadata of the stream's "finish"
 * (Phase M). The browser forwards them to the analytics as answer_received: numbers measured here,
 * never by the page. No text of the conversation, the manual or the key.
 */
export interface AnswerMetrics {
  model: string;
  provider: LlmProviderId;
  latencyMs: number;
  /** The whole prompt, cached or not (Phase R: compares the retrieval modes). */
  inputTokens: number | null;
  outputTokens: number | null;
  costUsd: number | null;
  /** true = the prefix (system + manual) came from the cache; null = the provider didn't say. */
  cacheHit: boolean | null;
  /** Whole manual or RAG chunks (the retrieval_mode flag, Phase R). */
  retrievalMode: RetrievalMode;
  /** Answer style of experiment 001 (the answer_style flag, Phase X). */
  answerStyle: AnswerStyle;
  /**
   * Present only when the answer came from the free test (Phase G2): the questions the person still
   * has today, for the screen. Absent = their own key: nothing changes for them.
   */
  free?: { questionsLeft: number };
  /** Present only when the answer hit the output cap and stops mid-text: the screen says so (G5). */
  cut?: true;
}

/** What is fixed for the whole answer: the fields of AnswerMetrics that aren't measured. */
export type AnswerContext = Pick<AnswerMetrics, "model" | "provider" | "retrievalMode" | "answerStyle"> &
  Partial<Pick<AnswerMetrics, "free">>;

/**
 * The `messageMetadata` callback of toUIMessageStreamResponse. Called for every part; only the
 * final "finish" carries metrics. The cache WRITE is outside the usage (Anthropic's provider
 * metadata, on finish-step), so the last finish-step's metadata is kept until then.
 */
export function answerMetadata(
  ctx: AnswerContext,
  latencyMs: () => number,
): (options: { part: TextStreamPart<ToolSet> }) => AnswerMetrics | undefined {
  let lastStepMetadata: ProviderMetadata | undefined;
  return ({ part }) => {
    if (part.type === "finish-step") lastStepMetadata = part.providerMetadata;
    if (part.type !== "finish") return undefined;
    const m = usageMetrics(part.totalUsage, lastStepMetadata);
    return {
      model: ctx.model,
      provider: ctx.provider,
      latencyMs: latencyMs(),
      inputTokens: promptTokens(ctx.provider, m),
      outputTokens: m.outputTokens,
      costUsd: answerCostUsd(ctx.model, { ...m, reasoningTokens: part.totalUsage.reasoningTokens ?? null }),
      cacheHit: m.cacheReadTokens === null ? null : m.cacheReadTokens > 0,
      retrievalMode: ctx.retrievalMode,
      answerStyle: ctx.answerStyle,
      ...(ctx.free ? { free: ctx.free } : {}),
      ...(part.finishReason === "length" ? { cut: true as const } : {}),
    };
  };
}

/** The per-answer fields of a trace (Phase O); the rest of the GenerationRecord is fixed per request. */
export type GenerationOutcome = Pick<
  GenerationRecord,
  "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens" | "costUsd" | "finishReason" | "error"
>;

/** Outcome of an answer that finished (a refusal included, with the tokens it spent). */
export function finishOutcome(
  model: string,
  usage: UsageMetrics,
  reasoningTokens: number | undefined,
  finishReason: FinishReason,
): GenerationOutcome {
  return {
    ...usage,
    costUsd: answerCostUsd(model, { ...usage, reasoningTokens: reasoningTokens ?? null }),
    finishReason,
    error: finishReason === "content-filter" ? { kind: "refused", httpStatus: null } : null,
  };
}

/**
 * Outcome of a provider error: only the kind of the friendly message and the HTTP status, never
 * the provider's text, which may echo the key.
 */
export function errorOutcome(error: unknown): GenerationOutcome {
  return {
    inputTokens: null,
    outputTokens: null,
    cacheReadTokens: null,
    cacheWriteTokens: null,
    costUsd: null,
    finishReason: null,
    error: {
      kind: friendlyErrorKind(error),
      httpStatus: APICallError.isInstance(error) ? (error.statusCode ?? null) : null,
    },
  };
}

/** Calls the recorder without ever letting it throw or reject into the answer. */
export function safeRecord(
  record: ((r: GenerationRecord) => void | Promise<void>) | undefined,
  r: GenerationRecord,
): void {
  if (!record) return;
  try {
    void Promise.resolve(record(r)).catch(() => {});
  } catch {
    // A lost trace is fine; a broken answer is not.
  }
}
