import "server-only";
import { randomUUID } from "node:crypto";
import { streamText, type LanguageModel } from "ai";
import type { ManualStore, RateLimiter } from "../core/ports";
import type { Retriever } from "../core/retriever";
import type { Config, ContextChunk } from "../core/types";
import { getGame } from "../core/catalog";
import { loadOtherNames, searchQuestion } from "../core/other-names";
import type { AnswerStyle } from "../core/prompt";
import { GameNotFoundError, ManualInvalidError } from "../core/errors";
import { generationProviderOptions } from "../llm/provider";
import { AnswerRefusedError, freeFriendlyErrorMessage, friendlyErrorMessage } from "../llm/errors";
import { friendlyErrors } from "../llm/friendly-errors";
import { FREE_EFFORT, freeWorstCase, historyBytes } from "../core/free-input";
import { FREE_MAX_OUTPUT_TOKENS, RAG_SEARCH_TIMEOUT_MS } from "../core/limits";
import { answerCostMicros } from "../core/micro-usd";
import { usageMetrics } from "../llm/usage";
import type { FreeUse, GenerationRecord } from "./llm-telemetry";
import { parseChatRequest, questionOf, searchTextOf, type ChatRequest } from "./chat-request";
import { buildModelMessages } from "./chat-messages";
import { answerMetadata, errorOutcome, finishOutcome, safeRecord, type GenerationOutcome } from "./chat-metrics";
import { loggableError } from "./log";
import { freeUnavailableResponse, reservationEnd, reserveFreeQuestion, withTimeout, type FreeAsk, type FreeDeps, type ReservationEnd } from "./free-chat";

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
  /**
   * RAG only: the whole-manual retriever that answers when the search, the database or the hourly
   * limit fails. Absent = the failure reaches the person (429 or 500).
   */
  fallbackRetriever?: Retriever;
  /** How long the search (and its counter) may take before the fallback. Default: RAG_SEARCH_TIMEOUT_MS. */
  searchTimeoutMs?: number;
  /** Answer style of this conversation (Phase X, experiment 001). Default: control. */
  answerStyle?: AnswerStyle;
  /** Clock in ms for the answer latency (Phase M). Default: Date.now. */
  now?: () => number;
  /**
   * Trace of each model call (Phase O): one record per answer, success or provider error. Absent =
   * no traces. Its failures are swallowed: the answer never depends on the telemetry.
   */
  recordGeneration?: (record: GenerationRecord) => void | Promise<void>;
  /**
   * The free test (Phase G2): its counters and its own retriever, so `retriever` and
   * `embeddingLimiter` above never apply to it. Absent = off; a request
   * that came in on the free key without it is refused (503), never served uncounted.
   */
  free?: FreeDeps;
}

/** Stream parts that carry the answer itself: once one went out, a provider error no longer gives the question back. */
const CONTENT_PARTS = new Set([
  "text-start",
  "text-delta",
  "reasoning-start",
  "reasoning-delta",
  "source",
  "file",
  "tool-input-start",
  "tool-input-delta",
  "tool-call",
  "tool-result",
]);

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
 *   1. per-IP limit (RAG only)     → 429, or the whole manual when there is a fallback
 *   2. resolve the game (catalog)  → 404
 *   3. Retriever.getContext        → manual chunks (ManualInvalidError → 500; a failed search → fallback)
 *   4. build the messages (buildModelMessages: system → manual → history, cache breakpoint)
 *   4b. free test only (Phase G2): reserve the worst case of this question → 429 / 422 / 503
 *   5. streamText → stream to useChat; provider errors become a friendly message
 * `freeAsk` says who asks on the free test; the route passes it only for a request served by it.
 */
export async function answerChat(
  deps: ChatDeps,
  request: ChatRequest,
  clientIp?: string | null,
  freeAsk?: FreeAsk,
): Promise<Response> {
  const now = deps.now ?? Date.now;
  const startedAt = now();
  const latencyMs = () => Math.max(0, Math.round(now() - startedAt));
  const { gameId, apiKey, model, provider, locale, history } = request;
  const free = request.free === true;
  // The reservation of the free test, once made: closed by settle or release (or left as is).
  let reservation: { end: ReservationEnd; questionsLeft: number; use: FreeUse } | undefined;

  // Wiring bug guard: never serve on the free key without the means to count it.
  if (free && (!deps.free || !freeAsk)) return freeUnavailableResponse(locale);

  const source = free ? deps.free! : deps;
  const fallback = deps.fallbackRetriever;
  const searchTimeoutMs = deps.searchTimeoutMs ?? RAG_SEARCH_TIMEOUT_MS;
  const logFallback = (reason: unknown) =>
    console.error("[api/chat] busca indisponível, usando o manual inteiro", loggableError(reason, apiKey));

  try {
    let retriever = source.retriever;

    // 1. Per-IP limit (Phase R): after the cheap checks, so invalid requests don't spend the
    //    quota; before the retriever, so nothing over the limit reaches the embeddings.
    if (source.embeddingLimiter) {
      const hit = source.embeddingLimiter.hit(clientIp || "unknown");
      const limit = fallback
        ? await withTimeout(hit, searchTimeoutMs).catch((err: unknown) => {
            logFallback(err);
            return null;
          })
        : await hit;
      // No embedding is spent: the counter is down or the limit was reached.
      if (fallback && !limit?.allowed) retriever = fallback;
      else if (limit && !limit.allowed) {
        return Response.json(
          { code: "too_many_questions", error: friendlyErrors(locale, provider).tooManyQuestions },
          { status: 429, headers: { "Retry-After": String(limit.retryAfterSeconds) } },
        );
      }
    }

    // 2. Does the game exist?
    const game = await getGame(deps.store, gameId);
    if (!game) throw new GameNotFoundError(gameId);

    const otherNames = await loadOtherNames(deps.store, gameId);

    // 3. Context. Full-context mode ignores the question and returns the whole manual; RAG searches with
    //    it and the previous question, plus the manual's terms for the other names the person used.
    const asked = retriever.stablePerGame === false ? searchTextOf(history) : questionOf(history);
    const question = searchQuestion(asked, otherNames);
    let chunks: ContextChunk[];
    if (fallback && retriever !== fallback) {
      try {
        chunks = await withTimeout(retriever.getContext(question, gameId), searchTimeoutMs);
      } catch (err) {
        logFallback(err);
        retriever = fallback;
        chunks = await fallback.getContext(question, gameId);
      }
    } else {
      chunks = await retriever.getContext(question, gameId);
    }

    // 4. Messages (order and cache breakpoint: see buildModelMessages).
    const stableManual = retriever.stablePerGame !== false;
    const messages = buildModelMessages({ game, chunks, otherNames, answerStyle: deps.answerStyle, provider, stableManual, history });

    // 4b. Free test: reserve the worst case BEFORE the model. Invalid requests, unknown games and
    //     unreadable manuals never got here, so they never spend a question.
    if (free) {
      const systemChars = messages.reduce((n, m) => n + (m.role === "system" && typeof m.content === "string" ? m.content.length : 0), 0);
      const reserved = await reserveFreeQuestion({
        deps: deps.free!,
        ask: freeAsk!,
        ip: clientIp ?? null,
        now: new Date(now()),
        worstCase: freeWorstCase({ systemChars, historyBytes: historyBytes(history) }),
        locale,
        apiKey,
      });
      if (!reserved.ok) return reserved.response;
      const { questionsLeft, monthPercent } = reserved;
      reservation = {
        end: reservationEnd(deps.free!.usage, reserved.reservationId, apiKey),
        questionsLeft,
        use: { group: freeAsk!.invite ? "invite" : "open", questionsLeft, monthPercent },
      };
    }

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
        ...(free ? { free: true as const } : {}),
        ...(reservation ? { freeUse: reservation.use } : {}),
        ...outcome,
      });
    let contentSeen = false;
    const result = streamText({
      model: deps.modelFor(apiKey, model),
      messages,
      // The free test has its own cap, effort and model: the server's LLM_* settings never reach it.
      maxOutputTokens: free ? FREE_MAX_OUTPUT_TOKENS : deps.llm.maxOutputTokens,
      providerOptions: generationProviderOptions({ provider, effort: free ? FREE_EFFORT : deps.llm.effort }),
      // F9: a refusal ends the stream "normally" with finishReason content-filter, leaving an empty
      // or cut answer. An error part right before the step's end turns it into a friendly error.
      experimental_transform: () =>
        new TransformStream({
          transform(part, controller) {
            if (CONTENT_PARTS.has(part.type)) contentSeen = true;
            if (part.type === "finish-step" && part.finishReason === "content-filter") {
              controller.enqueue({ type: "error", error: new AnswerRefusedError() });
            }
            controller.enqueue(part);
          },
        }),
      // Async on purpose: the AI SDK awaits onFinish before it closes the stream, so the settle
      // below ends before the serverless function can stop (confirmed in ai@5 streamText's flush).
      onFinish: async ({ usage, providerMetadata, finishReason }) => {
        // Confirms the prefix (system + manual) is being reused: from the
        // 2nd question on the same game (within the TTL), cacheReadTokens should be > 0.
        // If it stays 0, something in the prefix is changing (see lib/core/prompt.ts).
        // Never log conversation or manual content.
        const m = usageMetrics(usage, providerMetadata);
        console.info("[api/chat] uso", { gameId, model, ...m });
        trace(finishOutcome(model, m, usage.reasoningTokens, finishReason));
        // Finished, a refusal or a cut included: the real cost replaces the worst case. An unknown
        // cost leaves the reservation as it is (the safe side).
        await reservation?.end.settle(answerCostMicros(model, { ...m, reasoningTokens: usage.reasoningTokens ?? null }));
      },
      onError: async ({ error }) => {
        // The provider error may echo the key: only the cleaned version goes to the log.
        console.error("[api/chat] erro no stream", loggableError(error, apiKey));
        // The refusal has its trace in onFinish, with the tokens it spent.
        if (error instanceof AnswerRefusedError) return;
        trace(errorOutcome(error));
        // Error before any content: the question goes back. After content (or a closed page) the
        // reservation stays: the model may have spent tokens.
        if (!contentSeen) await reservation?.end.release();
      },
    });

    // Provider errors arrive INSIDE the stream (the HTTP status was already 200):
    // useChat only gets the friendly message in `errorText`.
    return result.toUIMessageStreamResponse({
      onError: (error) => (free ? freeFriendlyErrorMessage(error, locale) : friendlyErrorMessage(error, locale, provider)),
      messageMetadata: answerMetadata(
        { model, provider, retrievalMode, answerStyle, ...(reservation ? { free: { questionsLeft: reservation.questionsLeft } } : {}) },
        latencyMs,
      ),
    });
  } catch (err) {
    // A reservation made before the failure: nothing was sent to the person, so the question goes back.
    await reservation?.end.release();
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
