import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import type { RateLimiter, RateLimitResult } from "@/lib/core/ports";
import type { Retriever } from "@/lib/core/retriever";
import type { Config, GameId, GameMeta } from "@/lib/core/types";
import { friendlyErrors } from "@/lib/llm/friendly-errors";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// Phase R: the server pays for the embeddings of every RAG question, so each IP gets a limited
// number of questions per window. Over the limit → 429 before any embedding or model call.

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
const AZUL_MANUAL = "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais [PV].\n";
const LLM: Config["llm"] = { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 1234 };

function okModel() {
  return new MockLanguageModelV2({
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
}

class RecordingRetriever implements Retriever {
  questions: string[] = [];
  constructor(private readonly inner: Retriever) {}
  async getContext(question: string, gameId: GameId) {
    this.questions.push(question);
    return this.inner.getContext(question, gameId);
  }
}

/** Fake limiter: answers with a fixed result and records the keys it was asked about. */
class FakeLimiter implements RateLimiter {
  keys: string[] = [];
  constructor(private readonly result: RateLimitResult) {}
  async hit(key: string) {
    this.keys.push(key);
    return this.result;
  }
}

const ALLOW = { allowed: true, retryAfterSeconds: 0 };
const BLOCK = { allowed: false, retryAfterSeconds: 1234 };

function setup(limiter?: RateLimiter) {
  const s = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": AZUL_MANUAL } });
  const retriever = new RecordingRetriever(new FullTextRetriever(s));
  const model = okModel();
  const deps: ChatDeps = {
    store: s,
    retriever,
    llm: LLM,
    serverApiKey: "sk-ant-servidor-0000",
    modelFor: () => model,
    ...(limiter ? { embeddingLimiter: limiter } : {}),
  };
  return { deps, retriever, model };
}

function body(extra: Record<string, unknown> = {}) {
  return { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }], ...extra };
}

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => errorSpy.mockRestore());

describe("handleChat · limite de perguntas por IP (embeddings pagos pelo servidor)", () => {
  it("dentro do limite: responde normalmente e conta o IP da pessoa", async () => {
    const limiter = new FakeLimiter(ALLOW);
    const { deps, model } = setup(limiter);
    const res = await handleChat(deps, body(), null, "203.0.113.7");
    expect(res.status).toBe(200);
    await res.text();
    expect(limiter.keys).toEqual(["203.0.113.7"]);
    expect(model.doStreamCalls).toHaveLength(1);
  });

  it("acima do limite → 429 too_many_questions com Retry-After, sem buscar trechos nem chamar o modelo", async () => {
    const { deps, retriever, model } = setup(new FakeLimiter(BLOCK));
    const res = await handleChat(deps, body(), null, "203.0.113.7");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBe("1234");
    expect(await res.json()).toEqual({
      code: "too_many_questions",
      error: friendlyErrors("pt-BR").tooManyQuestions,
    });
    expect(retriever.questions).toEqual([]);
    await new Promise((r) => setTimeout(r, 20));
    expect(model.doStreamCalls).toHaveLength(0);
  });

  it("a mensagem do 429 sai no idioma do site", async () => {
    const { deps } = setup(new FakeLimiter(BLOCK));
    const res = await handleChat(deps, body({ locale: "en" }), null, "203.0.113.7");
    expect(await res.json()).toEqual({ code: "too_many_questions", error: friendlyErrors("en").tooManyQuestions });
  });

  it("vale também com a chave da própria pessoa: o embedding é pago pelo servidor", async () => {
    const limiter = new FakeLimiter(BLOCK);
    const { deps } = setup(limiter);
    const res = await handleChat(deps, body(), "sk-ant-usuario-1111", "203.0.113.7");
    expect(res.status).toBe(429);
  });

  it("requisição inválida ou sem chave não gasta a cota", async () => {
    const limiter = new FakeLimiter(ALLOW);
    const { deps } = setup(limiter);
    const noKey = await handleChat({ ...deps, serverApiKey: undefined }, body(), null, "203.0.113.7");
    expect(noKey.status).toBe(401);
    const invalid = await handleChat(deps, { gameId: "azul" }, null, "203.0.113.7");
    expect(invalid.status).toBe(400);
    const tooLong = await handleChat(
      deps,
      body({ messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "a".repeat(2001) }] }] }),
      null,
      "203.0.113.7",
    );
    expect(tooLong.status).toBe(400);
    // Only the valid request that follows is counted, exactly once.
    const ok = await handleChat(deps, body(), null, "203.0.113.7");
    await ok.text();
    expect(limiter.keys).toEqual(["203.0.113.7"]);
  });

  it("sem IP conhecido: conta num balde único 'unknown'", async () => {
    const limiter = new FakeLimiter(ALLOW);
    const { deps } = setup(limiter);
    const res = await handleChat(deps, body(), null, null);
    await res.text();
    expect(limiter.keys).toEqual(["unknown"]);
  });
});
