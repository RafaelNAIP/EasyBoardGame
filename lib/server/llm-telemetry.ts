import type { AnswerStyle } from "../core/prompt";
import type { RetrievalMode } from "../core/types";

/**
 * One answer of the bot as the server saw it (Phase O): numbers, ids and enums only. Built by
 * handleChat; turned into a PostHog $ai_generation here. Never the question, the answer, the manual
 * or the key: there is no field where they could fit.
 */
export interface GenerationRecord {
  /** Random per request: one answer = one trace. */
  traceId: string;
  gameId: string;
  model: string;
  provider: string;
  latencyMs: number;
  /** As the provider reports them (Anthropic: without the cache; Google/OpenAI: with it). */
  inputTokens: number | null;
  outputTokens: number | null;
  cacheReadTokens: number | null;
  cacheWriteTokens: number | null;
  costUsd: number | null;
  finishReason: string | null;
  retrievalMode: RetrievalMode;
  answerStyle: AnswerStyle;
  /** Ids of the manual chunks sent to the model ("<game>#<n>"), never their text. */
  chunkIds: string[];
  /** Provider error: only the friendly-error kind and the HTTP status, never the message. */
  error: { kind: string; httpStatus: number | null } | null;
  /** true = served by the free test (Phase G2). Absent = the person's own key. Never who asked. */
  free?: true;
  /** Use of the free test when this answer was reserved (Phase G5): numbers and an enum, never who. */
  freeUse?: FreeUse;
}

export interface FreeUse {
  /** The open test or an invite; which invite is never told. */
  group: "open" | "invite";
  /** Questions the person still has today; 0 = this answer used the last one. */
  questionsLeft: number;
  /** Percent of the site's month cap used before this question (the 50% and 80% alerts read it). */
  monthPercent: number;
}

export interface CaptureEvent {
  event: string;
  distinct_id: string;
  properties: Record<string, unknown>;
}

/** Adds the property only when the value is known: an unknown number is not a zero. */
function known(name: string, value: number | null): Record<string, number> {
  return value === null ? {} : { [name]: value };
}

/**
 * The $ai_generation event of PostHog's AI observability. No $ai_input / $ai_output_choices: the
 * conversation never leaves the server. No person profile; the id is the anonymous visitor id that
 * the feature flags also see, so traces line up with the experiment.
 */
export function posthogGenerationEvent(r: GenerationRecord, distinctId: string): CaptureEvent {
  return {
    event: "$ai_generation",
    distinct_id: distinctId,
    properties: {
      $process_person_profile: false,
      $ai_trace_id: r.traceId,
      $ai_session_id: distinctId,
      $ai_span_name: "chat",
      $ai_model: r.model,
      $ai_provider: r.provider,
      $ai_stream: true,
      $ai_latency: r.latencyMs / 1000,
      ...known("$ai_input_tokens", r.inputTokens),
      ...known("$ai_output_tokens", r.outputTokens),
      ...known("$ai_cache_read_input_tokens", r.cacheReadTokens),
      ...known("$ai_cache_creation_input_tokens", r.cacheWriteTokens),
      // Our own price table (lib/core/pricing.ts): PostHog keeps it instead of recomputing.
      ...(r.costUsd === null ? {} : { $ai_total_cost_usd: r.costUsd, $ai_cost_passthrough: true }),
      ...(r.finishReason === null ? {} : { $ai_stop_reason: r.finishReason }),
      $ai_is_error: r.error !== null,
      ...(r.error ? { $ai_error: r.error.kind, ...known("$ai_http_status", r.error.httpStatus) } : {}),
      game: r.gameId,
      retrieval_mode: r.retrievalMode,
      answer_style: r.answerStyle,
      chunk_ids: r.chunkIds,
      chunk_count: r.chunkIds.length,
      ...(r.free ? { free_tier: true } : {}),
      ...(r.freeUse
        ? { free_group: r.freeUse.group, free_questions_left: r.freeUse.questionsLeft, free_month_percent: r.freeUse.monthPercent }
        : {}),
    },
  };
}

export interface CaptureOptions {
  host: string;
  /** The project's public key (the same one the browser uses). */
  key: string;
  fetch?: typeof fetch;
  /** Past this, the trace is dropped: the answer never waits on PostHog. */
  timeoutMs?: number;
}

/** Sends one event to PostHog's capture endpoint (no SDK: one POST). Never throws. */
export function posthogCapture(opts: CaptureOptions): (event: CaptureEvent) => Promise<void> {
  const doFetch = opts.fetch ?? fetch;
  const timeoutMs = opts.timeoutMs ?? 1000;
  return async (event) => {
    try {
      await doFetch(`${opts.host}/i/v0/e/`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ api_key: opts.key, ...event }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      // A lost trace is fine; a broken answer is not.
    }
  };
}

/**
 * Per request: the recorder handleChat calls, sending each record under the anonymous visitor id
 * the route computed once and also gave the feature flags, so traces split by variant.
 */
export function visitorTraces(
  capture: (event: CaptureEvent) => Promise<void>,
): (visitorId: string) => (record: GenerationRecord) => Promise<void> {
  return (visitorId) => (record) => capture(posthogGenerationEvent(record, visitorId));
}
