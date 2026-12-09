import "server-only";
import { randomUUID } from "node:crypto";
import { streamText, type LanguageModel } from "ai";
import type { ManualStore, RateLimiter } from "../core/ports";
import type { Retriever } from "../core/retriever";
import type { Config } from "../core/types";
import { getGame } from "../core/catalog";
import type { AnswerStyle } from "../core/prompt";
import { GameNotFoundError, ManualInvalidError } from "../core/errors";
import { generationProviderOptions } from "../llm/provider";
import { AnswerRefusedError, friendlyErrorMessage } from "../llm/errors";
import { friendlyErrors } from "../llm/friendly-errors";
import { usageMetrics } from "../llm/usage";
import type { GenerationRecord } from "./llm-telemetry";
import { parseChatRequest, questionOf, type ChatRequest } from "./chat-request";
import { buildModelMessages } from "./chat-messages";
import { answerMetadata, errorOutcome, finishOutcome, safeRecord, type GenerationOutcome } from "./chat-metrics";
import { loggableError } from "./log";

/** Chat dependencies: injected by the route (production) or by the tests (fakes + model mock). */
export interface ChatDeps {
  store: ManualStore;
  retriever: Retriever;
  /** Creates the model with this request's key and model (F10 · bring your own key). */
  modelFor: (apiKey: string, model: string) => LanguageModel;
  /** Server key, used only when no key comes in the header. Absent on deploy. */
  serverApiKey?: string;
  llm: Config["llm"];
  /**
   * Per-IP limit for questions whose embeddings the server pays (RAG, Phase R). Absent = no
   * limit (full-manual mode spends nothing of the server's).
   */
  embeddingLimiter?: RateLimiter;
  /** Answer style of this conversation (Phase X, experiment 001). Default: control. */
  answerStyle?: AnswerStyle;
  /** Clock in ms for the answer latency (Phase M). Default: Date.now. */
  now?: () => number;
  /**
   * Trace of each model call (Phase O): one record per answer, success or provider error. Absent =
   * no traces. Its failures are swallowed: the answer never depends on the telemetry.
   */
  recordGeneration?: (record: GenerationRecord) => void | Promise<void>;
}

/**
 * POST /api/chat logic without Next: body already parsed from JSON → Response.
 * Checks the body (parseChatRequest: 401/400) and answers it (answerChat). The route calls the two
 * steps itself, because it picks the feature flags in between with the parsed request.
 */
export async function handleChat(
  deps: ChatDeps,
  body: unknown,
  apiKeyHeader?: string | null,
  clientIp?: string | null,
): Promise<Response> {
  const parsed = parseChatRequest(body, apiKeyHeader, deps);
  return parsed.ok ? answerChat(deps, parsed.request, clientIp) : parsed.response;
}

/**
 * Answers a request that already passed parseChatRequest:
 *   1. per-IP limit (RAG only)     → 429
 *   2. resolve the game (catalog)  → 404
 *   3. Retriever.getContext        → manual chunks (ManualInvalidError → 500)
 *   4. build the messages (buildModelMessages: system → manual → history, cache breakpoint)
 *   5. streamText → stream to useChat; provider errors become a friendly message
 */
export async function answerChat(
  deps: ChatDeps,
  request: ChatRequest,
  clientIp?: string | null,
): Promise<Response> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const latencyMs = () => Math.max(0, Math.round(now() - startedAt));
  const { gameId, apiKey, model, provider, locale, history } = request;

  try {
    // 1. Per-IP limit (Phase R): after the cheap checks, so invalid requests don't spend the
    //    quota; before the retriever, so nothing over the limit reaches the embeddings.
    if (deps.embeddingLimiter) {
      const limit = await deps.embeddingLimiter.hit(clientIp || "unknown");
      if (!limit.allowed) {
        return Response.json(
          { code: "too_many_questions", error: friendlyErrors(locale, provider).tooManyQuestions },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
        );
      }
    }

    // 2. Does the game exist?
    const game = await getGame(deps.store, gameId);
    if (!game) throw new GameNotFoundError(gameId);

    // 3. Context. Full-context mode ignores the question and returns the whole manual; RAG searches with it.
    const chunks = await deps.retriever.getContext(questionOf(history), gameId);

    // 4. Messages (order and cache breakpoint: see buildModelMessages).
    const stableManual = deps.retriever.stablePerGame !== false;
    const messages = buildModelMessages({ game, chunks, answerStyle: deps.answerStyle, provider, stableManual, history });

    // 5. Streaming generation
    const traceId = randomUUID();
    const retrievalMode = stableManual ? "full_context" : "rag";
    const answerStyle = deps.answerStyle ?? "control";
    const trace = (outcome: GenerationOutcome) =>
      safeRecord(deps.recordGeneration, {
        traceId,
        gameId,
        model,
        provider,
        latencyMs: latencyMs(),
        retrievalMode,
        answerStyle,
        chunkIds: chunks.map((c) => c.id),
        ...outcome,
      });
    const result = streamText({
      model: deps.modelFor(apiKey, model),
      messages,
      maxOutputTokens: deps.llm.maxOutputTokens,
      providerOptions: generationProviderOptions({ provider, effort: deps.llm.effort }),
      // F9: a refusal ends the stream "normally" with finishReason content-filter, leaving an empty
      // or cut answer. An error part right before the step's end turns it into a friendly error.
      experimental_transform: () =>
        new TransformStream({
          transform(part, controller) {
            if (part.type === "finish-step" && part.finishReason === "content-filter") {
              controller.enqueue({ type: "error", error: new AnswerRefusedError() });
            }
            controller.enqueue(part);
          },
        }),
      onFinish: ({ usage, providerMetadata, finishReason }) => {
        // Confirms the prefix (system + manual) is being reused: from the
        // 2nd question on the same game (within the TTL), cacheReadTokens should be > 0.
        // If it stays 0, something in the prefix is changing (see lib/core/prompt.ts).
        // Never log conversation or manual content.
        const m = usageMetrics(usage, providerMetadata);
        console.info("[api/chat] uso", { gameId, model, ...m });
        trace(finishOutcome(model, m, usage.reasoningTokens, finishReason));
      },
      onError: ({ error }) => {
        // The provider error may echo the key: only the cleaned version goes to the log.
        console.error("[api/chat] erro no stream", loggableError(error, apiKey));
        // The refusal has its trace in onFinish, with the tokens it spent.
        if (error instanceof AnswerRefusedError) return;
        trace(errorOutcome(error));
      },
    });

    // Provider errors arrive INSIDE the stream (the HTTP status was already 200):
    // useChat only gets the friendly message in `errorText`.
    return result.toUIMessageStreamResponse({
      onError: (error) => friendlyErrorMessage(error, locale, provider),
      messageMetadata: answerMetadata({ model, provider, retrievalMode, answerStyle }, latencyMs),
    });
  } catch (err) {
    // Stable code + message in the site language (A2); the domain error's text never goes out.
    const errors = friendlyErrors(locale, provider);
    if (err instanceof GameNotFoundError) {
      return Response.json({ code: "game_not_found", error: errors.gameNotFound }, { status: 404 });
    }
    if (err instanceof ManualInvalidError) {
      console.error("[api/chat] manual inválido", loggableError(err, apiKey));
      return Response.json({ code: "manual_unavailable", error: errors.manualUnavailable }, { status: 500 });
    }
    console.error("[api/chat] erro", loggableError(err, apiKey));
    return Response.json({ code: "internal_error", error: errors.internalError }, { status: 500 });
  }
}
