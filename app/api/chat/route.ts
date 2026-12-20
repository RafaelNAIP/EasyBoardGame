import { getContainer } from "@/lib/server/container";
import { API_KEY_HEADER } from "@/lib/core/api";
import { answerChat } from "@/lib/server/chat-handler";
import { parseChatRequest } from "@/lib/server/chat-request";
import { clientIp } from "@/lib/server/client-ip";
import { chooseRetrieval } from "@/lib/server/retrieval-mode";
import { chooseAnswerStyle } from "@/lib/server/answer-style";
import { isSameSiteRequest } from "@/lib/server/free-origin";
import { identifyPerson } from "@/lib/server/free-person";

export const runtime = "nodejs"; // needs node:fs to read manuais/
export const maxDuration = 60;

/**
 * POST /api/chat: only adapts Next. All the logic (key, validation, 404, messages,
 * cache, friendly errors) lives in `parseChatRequest` and `answerChat`, tested without Next.
 */
export async function POST(req: Request): Promise<Response> {
  const body: unknown = await req.json().catch(() => null);
  const { config, store, retrieval, answerStyle: styleOptions, visitorId, traces, modelFor, serverApiKey, questionLimiter, free } =
    getContainer();
  // Phase G2: the free test is offered only to requests from our own pages (Origin), so another site
  // cannot spend the balance and the Android app keeps getting "missing key".
  const freeOffer = free && isSameSiteRequest(req.headers, req.url) ? free : undefined;
  // The body is parsed once: a request that fails here never reaches the feature flags.
  const parsed = parseChatRequest(body, req.headers.get(API_KEY_HEADER), {
    serverApiKey,
    llm: config.llm,
    freeApiKey: freeOffer?.apiKey,
  });
  if (!parsed.ok) return parsed.response;
  const { request } = parsed;
  const ip = clientIp(req.headers);
  // The anonymous visitor id, computed once: the session (Phase X: one conversation keeps its
  // variant) or the IP without one. Every flag and the trace get this same id.
  const visitor = visitorId(ip, request.sessionId);
  // The free test: a signed cookie says who is asking; a new person gets their cookie on the answer.
  const person = request.free && freeOffer
    ? identifyPerson(req.headers.get("cookie"), freeOffer.cookieKey, { secure: process.env.NODE_ENV === "production" })
    : undefined;
  // retrieval_mode flag (Phase R): whole manual or RAG, per conversation; a lesson from scratch
  // always gets the whole manual. Never throws. The free test always gets the whole manual (no flag).
  const [{ retriever, embeddingLimiter }, answerStyle] = await Promise.all([
    request.free ? { retriever: retrieval.full, embeddingLimiter: undefined } : chooseRetrieval(retrieval, visitor, request.question),
    // answer_style flag (Phase X, experiment 001): same anonymous visitor; control on any failure.
    chooseAnswerStyle(styleOptions, visitor),
  ]);
  const res = await answerChat(
    {
      store,
      retriever,
      llm: config.llm,
      // The RAG limit, or the E2E one (E2E_QUESTION_LIMIT).
      embeddingLimiter: embeddingLimiter ?? questionLimiter,
      answerStyle,
      // Phase O: one trace per answer in PostHog (numbers and ids only), when it is configured.
      recordGeneration: traces?.(visitor),
      // The real provider, or the E2E fake model (E2E_FAKE_LLM): the container picks.
      modelFor,
      ...(freeOffer ? { free: { usage: freeOffer.usage, retriever: retrieval.full } } : {}),
    },
    request,
    ip,
    // No invite yet (G4): the open test.
    person ? { personId: person.personId, invite: null } : undefined,
  );
  if (person?.setCookie) res.headers.append("Set-Cookie", person.setCookie);
  return res;
}
