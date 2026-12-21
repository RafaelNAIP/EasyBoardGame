import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { simulateReadableStream, type FinishReason, type TextStreamPart, type ToolSet } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { handleChat } from "@/lib/server/chat-handler";
import { answerMetadata, type AnswerContext } from "@/lib/server/chat-metrics";
import { SERVER_KEY, azulStore, llmConfig, sseChunks } from "../../helpers/chat";

// G5: an answer that hits the output cap ends "normally" (finishReason length). The screen needs to
// know, or the text just stops mid-sentence.

const CTX: AnswerContext = { model: "claude-haiku-5-5", provider: "anthropic", retrievalMode: "full_context", answerStyle: "control" };
const finish = (finishReason: FinishReason) =>
  ({ type: "finish", finishReason, totalUsage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 } }) as unknown as TextStreamPart<ToolSet>;

describe("answerMetadata · resposta cortada", () => {
  it("parou no limite de tamanho → cut: true, com as medidas de sempre", () => {
    const m = answerMetadata({ ...CTX, free: { questionsLeft: 2 } }, () => 5)({ part: finish("length") });
    expect(m).toMatchObject({ cut: true, outputTokens: 5, free: { questionsLeft: 2 } });
  });

  it.each(["stop", "content-filter", "error", "other", "unknown"] as const)("%s: o campo nem existe", (reason) => {
    expect(answerMetadata(CTX, () => 5)({ part: finish(reason) })).not.toHaveProperty("cut");
  });
});

describe("handleChat · resposta cortada", () => {
  beforeEach(() => void vi.spyOn(console, "info").mockImplementation(() => {}));
  afterEach(() => void vi.restoreAllMocks());

  it("o texto chega inteiro até o corte, sem erro, e o finish leva cut: true", async () => {
    const store = azulStore();
    const model = new MockLanguageModelV2({
      doStream: async () => ({
        stream: simulateReadableStream({
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "t1" },
            { type: "text-delta", id: "t1", delta: "Vence quem tiver" },
            { type: "text-end", id: "t1" },
            { type: "finish", finishReason: "length", usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } },
          ],
        }),
      }),
    });
    const res = await handleChat(
      { store, retriever: new FullTextRetriever(store), llm: llmConfig(), serverApiKey: SERVER_KEY, modelFor: () => model },
      { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Me ensina tudo" }] }] },
    );
    const chunks = await sseChunks(res);
    expect(chunks.filter((c) => c.type === "text-delta").map((c) => c.delta).join("")).toBe("Vence quem tiver");
    expect(chunks.filter((c) => c.type === "error")).toEqual([]);
    expect(chunks.find((c) => c.type === "finish")?.messageMetadata).toMatchObject({ cut: true });
  });
});
