import { getContainer } from "@/lib/server/container";
import { API_KEY_HEADER } from "@/lib/core/api";
import { answerChat } from "@/lib/server/chat-handler";
import { parseChatRequest } from "@/lib/server/chat-request";
import { getLanguageModel } from "@/lib/llm/provider";
import { clientIp } from "@/lib/server/client-ip";
import { chooseRetrieval } from "@/lib/server/retrieval-mode";
import { chooseAnswerStyle } from "@/lib/server/answer-style";

export const runtime = "nodejs"; // needs node:fs to read manuais/
export const maxDuration = 60;

/**
 * POST /api/chat: only adapts Next. All the logic (key, validation, 404, messages,
 * cache, friendly errors) lives in `parseChatRequest` and `answerChat`, tested without Next.
 */
export async function POST(req: Request): Promise<Response> {
  const body: unknown = await req.json().catch(() => null);
  const { config, store, retrieval, answerStyle: styleOptions, traces, serverApiKey } = getContainer();
  // The body is parsed once: a request that fails here never reaches the feature flags.
  const parsed = parseChatRequest(body, req.headers.get(API_KEY_HEADER), { serverApiKey, llm: config.llm });
  if (!parsed.ok) return parsed.response;
  const { request } = parsed;
  const ip = clientIp(req.headers);
  // retrieval_mode flag (Phase R): whole manual or RAG, per conversation (Phase X: the anonymous
  // session id; the IP without one); a lesson from scratch always gets the whole manual. Never throws.
  const [{ retriever, embeddingLimiter }, answerStyle] = await Promise.all([
    chooseRetrieval(retrieval, ip, request.question, request.sessionId),
    // answer_style flag (Phase X, experiment 001): same anonymous visitor; control on any failure.
    chooseAnswerStyle(styleOptions, ip, request.sessionId),
  ]);
  return answerChat(
    {
      store,
      retriever,
      llm: config.llm,
      embeddingLimiter,
      answerStyle,
      // Phase O: one trace per answer in PostHog (numbers and ids only), when it is configured.
      recordGeneration: traces?.(ip, request.sessionId),
      modelFor: (apiKey, model) => getLanguageModel(config.llm, apiKey, model),
    },
    request,
    ip,
  );
}
