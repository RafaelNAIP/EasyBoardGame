import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { FRIENDLY_ERRORS_BY_LOCALE } from "@/lib/llm/friendly-errors";
import type { GenerationRecord } from "@/lib/server/llm-telemetry";
import type { Config, GameMeta } from "@/lib/core/types";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// F9: a model refusal (Anthropic stop_reason "refusal", OpenAI/Gemini content filter) arrives as
// finishReason "content-filter". It used to show an empty or cut answer; now it is a friendly error
// in the stream, like the provider errors, and the trace records its kind.

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
const LLM: Config["llm"] = { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 1234 };

const model = (finishReason: "stop" | "content-filter", text = "") =>
  new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          ...(text
            ? ([
                { type: "text-start", id: "t1" },
                { type: "text-delta", id: "t1", delta: text },
                { type: "text-end", id: "t1" },
              ] as const)
            : []),
          {
            type: "finish",
            finishReason,
            usage: { inputTokens: 30, outputTokens: 2, totalTokens: 32 },
          },
        ],
      }),
    }),
  });

function setup(m: MockLanguageModelV2) {
  const s = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais.\n" } });
  const records: GenerationRecord[] = [];
  const deps: ChatDeps = {
    store: s,
    retriever: new FullTextRetriever(s),
    llm: LLM,
    serverApiKey: "sk-ant-servidor-0000",
    modelFor: () => m,
    recordGeneration: (r) => void records.push(r),
  };
  return { deps, records };
}

const body = (locale = "pt-BR") => ({
  gameId: "azul",
  locale,
  messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }],
});

async function sseChunks(res: Response): Promise<Array<Record<string, unknown>>> {
  return (await res.text())
    .split("\n")
    .filter((l) => l.startsWith("data: ") && l !== "data: [DONE]")
    .map((l) => JSON.parse(l.slice("data: ".length)) as Record<string, unknown>);
}
const flush = () => new Promise((r) => setTimeout(r, 20));

describe("handleChat · recusa do modelo (F9)", () => {
  beforeEach(() => {
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("recusa sem texto → erro amigável no stream, no idioma do site", async () => {
    const { deps } = setup(model("content-filter"));
    const errors = (await sseChunks(await handleChat(deps, body("en")))).filter((c) => c.type === "error");
    expect(errors).toEqual([{ type: "error", errorText: FRIENDLY_ERRORS_BY_LOCALE.en.refused }]);
  });

  it("recusa no meio da resposta → o texto parcial chega e o erro vem depois", async () => {
    const { deps } = setup(model("content-filter", "Vence quem"));
    const chunks = await sseChunks(await handleChat(deps, body()));
    const types = chunks.map((c) => c.type);
    expect(types).toContain("text-delta");
    expect(chunks.filter((c) => c.type === "error")).toEqual([
      { type: "error", errorText: FRIENDLY_ERRORS_BY_LOCALE["pt-BR"].refused },
    ]);
    expect(types.indexOf("error")).toBeGreaterThan(types.lastIndexOf("text-delta"));
  });

  it("resposta normal não vira erro", async () => {
    const { deps } = setup(model("stop", "Vence quem tiver mais."));
    const chunks = await sseChunks(await handleChat(deps, body()));
    expect(chunks.filter((c) => c.type === "error")).toEqual([]);
  });

  it("trace da recusa: um registro só, com o tipo refused e os tokens gastos", async () => {
    const { deps, records } = setup(model("content-filter"));
    await (await handleChat(deps, body())).text();
    await flush();
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      finishReason: "content-filter",
      inputTokens: 30,
      outputTokens: 2,
      error: { kind: "refused", httpStatus: null },
    });
  });
});
