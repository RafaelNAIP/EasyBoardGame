import { getContainer } from "@/lib/server/container";
import { API_KEY_HEADER, handleChat } from "@/lib/server/chat-handler";
import { getLanguageModel } from "@/lib/llm/provider";

export const runtime = "nodejs"; // needs node:fs to read manuais/
export const maxDuration = 60;

/**
 * POST /api/chat: only adapts Next. All the logic (key, validation, 404, messages,
 * cache, friendly errors) lives in `handleChat`, tested without Next.
 */
export async function POST(req: Request): Promise<Response> {
  const body: unknown = await req.json().catch(() => null);
  const { config, store, retriever, serverApiKey } = getContainer();
  return handleChat(
    {
      store,
      retriever,
      llm: config.llm,
      serverApiKey,
      modelFor: (apiKey, model) => getLanguageModel(config.llm, apiKey, model),
    },
    body,
    req.headers.get(API_KEY_HEADER),
  );
}
