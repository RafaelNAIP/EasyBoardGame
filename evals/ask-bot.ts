import type { GameId } from "../lib/core/types";
import type { EvalTurn } from "./types";

export interface AskBotOptions {
  baseUrl: string;
  /** Earlier turns sent before the question (conversation cases). */
  before?: EvalTurn[];
  /** Injectable for tests (default: global fetch). */
  fetch?: typeof fetch;
  /** Clock in ms for the latency (default: performance.now). */
  now?: () => number;
}

/** The answer plus what was measured: latency here and the server's metrics (finish metadata). */
export interface MeasuredAnswer {
  text: string;
  /** From sending the question to the last byte of the answer, as the user waits for it. */
  latencyMs: number;
  /** The server's AnswerMetrics, or null if it sent none. */
  server: Record<string, unknown> | null;
  /** The server's own `model`, `provider` and `answerStyle` (null if it sent none), passed on to the report. */
  model: string | null;
  provider: string | null;
  answerStyle: string | null;
}

/**
 * Asks the question through the real POST /api/chat and returns the full answer text.
 * Same body useChat sends; reads the UI message stream (SSE) and joins the `text-delta`s.
 * Throws `HTTP <status>[: error]` for an error response and `stream: <message>` for an in-stream error.
 */
export async function askBot(gameId: GameId, question: string, opts: AskBotOptions): Promise<string> {
  return (await askBotMeasured(gameId, question, opts)).text;
}

/** askBot plus latency and the server's metrics (Phase R: compares full_context and rag). */
export async function askBotMeasured(gameId: GameId, question: string, opts: AskBotOptions): Promise<MeasuredAnswer> {
  const doFetch = opts.fetch ?? fetch;
  const now = opts.now ?? (() => performance.now());
  const startedAt = now();
  const turns = (opts.before ?? []).flatMap((t) => [
    { role: "user", text: t.question },
    { role: "assistant", text: t.answer },
  ]);
  const messages = [...turns, { role: "user", text: question }].map((m, i) => ({
    id: String(i + 1),
    role: m.role,
    parts: [{ type: "text", text: m.text }],
  }));
  const url = `${opts.baseUrl.replace(/\/+$/, "")}/api/chat`;
  const res = await doFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ gameId, messages }),
  });

  if (!res.ok) throw new Error(`HTTP ${res.status}${await errorDetail(res)}`);

  // Read everything before splitting lines: an event may be cut across network chunks.
  const sse = await res.text();
  const latencyMs = Math.round(now() - startedAt);
  let text = "";
  let server: Record<string, unknown> | null = null;
  for (const line of sse.split("\n")) {
    if (!line.startsWith("data: ")) continue;
    const data = line.slice("data: ".length);
    if (data === "[DONE]") break;
    const chunk = JSON.parse(data) as { type: string; delta?: string; errorText?: string; messageMetadata?: unknown };
    if (chunk.type === "text-delta") text += chunk.delta ?? "";
    else if (chunk.type === "finish" && typeof chunk.messageMetadata === "object" && chunk.messageMetadata !== null) {
      server = chunk.messageMetadata as Record<string, unknown>;
    }
    else if (chunk.type === "error") throw new Error(`stream: ${chunk.errorText ?? "erro desconhecido"}`);
  }
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  return {
    text,
    latencyMs,
    server,
    model: str(server?.model),
    provider: str(server?.provider),
    answerStyle: str(server?.answerStyle),
  };
}

async function errorDetail(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { error?: unknown };
    return typeof body.error === "string" ? `: ${body.error}` : "";
  } catch {
    return "";
  }
}
