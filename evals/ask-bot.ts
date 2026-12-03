import type { GameId } from "../lib/core/types";

export interface AskBotOptions {
  baseUrl: string;
  /** Injectable for tests (default: global fetch). */
  fetch?: typeof fetch;
}

/**
 * Asks the question through the real POST /api/chat and returns the full answer text.
 * Same body useChat sends; reads the UI message stream (SSE) and joins the `text-delta`s.
 * Throws `HTTP <status>[: error]` for an error response and `stream: <message>` for an in-stream error.
 */
export async function askBot(gameId: GameId, question: string, opts: AskBotOptions): Promise<string> {
  const doFetch = opts.fetch ?? fetch;
  const url = `${opts.baseUrl.replace(/\/+$/, "")}/api/chat`;
  const res = await doFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      gameId,
      messages: [{ id: "1", role: "user", parts: [{ type: "text", text: question }] }],
    }),
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}${await errorDetail(res)}`);

  // Read everything before splitting lines: an event may be cut across network chunks.
  const sse = await res.text();
  let text = "";
  for (const line of sse.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const data = line.slice("data: ".length);
    if (data === "[DONE]") break;
    const chunk = JSON.parse(data) as { type: string; delta?: string; errorText?: string };
    if (chunk.type === "text-delta") text += chunk.delta ?? "";
    else if (chunk.type === "error") throw new Error(`stream: ${chunk.errorText ?? "erro desconhecido"}`);
  }
  return text;
}

async function errorDetail(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body.error === "string" ? `: ${body.error}` : "";
  } catch {
    return "";
  }
}
