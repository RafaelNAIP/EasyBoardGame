import { getContainer } from "@/lib/server/container";
import { handleChat } from "@/lib/server/chat-handler";
import { getLanguageModel } from "@/lib/llm/provider";

export const runtime = "nodejs"; // precisa de node:fs para ler manuais/
export const maxDuration = 60;

/**
 * POST /api/chat: só adapta o Next. Toda a lógica (validação, 404, mensagens,
 * cache, erros amigáveis) está em `handleChat`, testada sem Next.
 */
export async function POST(req: Request): Promise<Response> {
  const body: unknown = await req.json().catch(() => null);
  const { config, store, retriever } = getContainer();
  return handleChat(
    { store, retriever, model: getLanguageModel(config.llm), llm: config.llm },
    body,
  );
}
