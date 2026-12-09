import { simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import type { Retriever } from "@/lib/core/retriever";
import type { Config, GameId, GameMeta } from "@/lib/core/types";
import { MemoryManualStore } from "./memory-manual-store";

// Shared arrangement for the chat-handler tests. Only setup lives here: every assertion stays in
// the test files. Variations between files are parameters, never a changed default.

export const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
export const AZUL_MANUAL = "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais [PV].\n";

export const SERVER_KEY = "sk-ant-servidor-0000";
export const USER_KEY = "sk-ant-usuario-1111";

/** Anthropic LLM config; the model id varies between test files. */
export function llmConfig(model = "claude-haiku-5-5"): Config["llm"] {
  return { provider: "anthropic", model, maxOutputTokens: 1234 };
}

/** In-memory store with the Azul game; the manual text varies between test files. */
export function azulStore(manual = AZUL_MANUAL) {
  return new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": manual } });
}

/** Model that streams `text` and finishes with 1 input and 1 output token. */
export function textModel(text = "ok") {
  return new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: text },
          { type: "text-end", id: "t1" },
          { type: "finish", finishReason: "stop", usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } },
        ],
      }),
    }),
  });
}

/** Model whose stream call throws `error`. */
export function failingModel(error: unknown) {
  return new MockLanguageModelV2({
    doStream: async () => {
      throw error;
    },
  });
}

/** Reads useChat's SSE stream and returns the objects from each `data:`. */
export async function sseChunks(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split("\n")
    .filter((l) => l.startsWith("data: ") && l !== "data: [DONE]")
    .map((l) => JSON.parse(l.slice("data: ".length)) as Record<string, unknown>);
}

/** streamText calls the model asynchronously: waits for pending tasks before checking. */
export const flush = () => new Promise((r) => setTimeout(r, 20));

/** Retriever that records the questions it was asked, then delegates. */
export class RecordingRetriever implements Retriever {
  questions: string[] = [];
  constructor(private readonly inner: Retriever) {}
  async getContext(question: string, gameId: GameId) {
    this.questions.push(question);
    return this.inner.getContext(question, gameId);
  }
}
