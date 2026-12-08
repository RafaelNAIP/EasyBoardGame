import { getContainer } from "@/lib/server/container";
import { API_KEY_HEADER, chatQuestion, chatSessionId, handleChat } from "@/lib/server/chat-handler";
import { getLanguageModel } from "@/lib/llm/provider";
import { clientIp } from "@/lib/server/client-ip";
import { chooseRetrieval } from "@/lib/server/retrieval-mode";

export const runtime = "nodejs"; // needs node:fs to read manuais/
export const maxDuration = 60;

/**
 * POST /api/chat: only adapts Next. All the logic (key, validation, 404, messages,
 * cache, friendly errors) lives in `handleChat`, tested without Next.
 */
export async function POST(req: Request): Promise<Response> {
  const body: unknown = await req.json().catch(() => null);
  const { config, store, retrieval, serverApiKey } = getContainer();
  const ip = clientIp(req.headers);
  // retrieval_mode flag (Phase R): whole manual or RAG, per conversation (Phase X: the anonymous
  // session id; the IP without one); a lesson from scratch always gets the whole manual. Never throws.
  const { retriever, embeddingLimiter } = await chooseRetrieval(retrieval, ip, chatQuestion(body), chatSessionId(body));
  return handleChat(
    {
      store,
      retriever,
      llm: config.llm,
      serverApiKey,
      embeddingLimiter,
      modelFor: (apiKey, model) => getLanguageModel(config.llm, apiKey, model),
    },
    body,
    req.headers.get(API_KEY_HEADER),
    ip,
  );
}
