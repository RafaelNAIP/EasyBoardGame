import { getContainer } from "@/lib/server/container";
import { API_KEY_HEADER, handleChat } from "@/lib/server/chat-handler";
import { getLanguageModel } from "@/lib/llm/provider";

export const runtime = "nodejs"; // precisa de node:fs para ler manuais/
export const maxDuration = 60;

/**
 * POST /api/chat: só adapta o Next. Toda a lógica (chave, validação, 404, mensagens,
 * cache, erros amigáveis) está em `handleChat`, testada sem Next.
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
