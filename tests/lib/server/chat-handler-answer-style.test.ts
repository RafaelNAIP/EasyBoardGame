import { describe, expect, it } from "vitest";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { SYSTEM_PROMPT, buildSystemPrompt } from "@/lib/core/prompt";
import type { Config, GameMeta } from "@/lib/core/types";
import { parseEnv } from "@/lib/env";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// Phase X, experiment 001: the conversation's answer style picks the system prompt. Without one, the
// prompt is the one the site always used (control).

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
const LLM: Config["llm"] = { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 1234 };

function setup(over: Partial<ChatDeps> = {}) {
  const s = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais.\n" } });
  const model = new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: "ok" },
          { type: "text-end", id: "t1" },
          { type: "finish", finishReason: "stop", usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } },
        ],
      }),
    }),
  });
  const deps: ChatDeps = { store: s, retriever: new FullTextRetriever(s), llm: LLM, serverApiKey: "sk-ant-servidor-0000", modelFor: () => model, ...over };
  return { deps, model };
}

const body = { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }] };

describe("handleChat · estilo de resposta (experimento 001)", () => {
  it("sem estilo → o prompt de sempre (control)", async () => {
    const { deps, model } = setup();
    await (await handleChat(deps, body)).text();
    expect(model.doStreamCalls[0]!.prompt[0]).toMatchObject({ role: "system", content: SYSTEM_PROMPT });
  });

  it("short_first → o prompt da variante, no mesmo lugar (com o cache do system prompt)", async () => {
    const { deps, model } = setup({ answerStyle: "short_first" });
    await (await handleChat(deps, body)).text();
    expect(model.doStreamCalls[0]!.prompt[0]).toMatchObject({ role: "system", content: buildSystemPrompt("short_first") });
  });
});

describe("ANSWER_STYLE (env)", () => {
  it("vazio = decide a flag; control ou short_first fixam a variante; outro valor → erro", () => {
    expect(parseEnv({}).ANSWER_STYLE).toBeUndefined();
    expect(parseEnv({ ANSWER_STYLE: "" }).ANSWER_STYLE).toBeUndefined();
    expect(parseEnv({ ANSWER_STYLE: "short_first" }).ANSWER_STYLE).toBe("short_first");
    expect(parseEnv({ ANSWER_STYLE: "control" }).ANSWER_STYLE).toBe("control");
    expect(() => parseEnv({ ANSWER_STYLE: "curto" })).toThrow(/ANSWER_STYLE/);
  });
});
