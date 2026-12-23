import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { askBot, askBotMeasured } from "../../evals/ask-bot";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { FRIENDLY_ERRORS } from "@/lib/llm/friendly-errors";
import type { GameMeta } from "@/lib/core/types";
import { MemoryManualStore } from "../helpers/memory-manual-store";

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };

/** Fake model that returns the answer in several pieces (like the real stream). */
function model(parts: string[][]) {
  const chunks = [
    { type: "stream-start" as const, warnings: [] },
    ...parts.flatMap((deltas, i) => [
      { type: "text-start" as const, id: `t${i}` },
      ...deltas.map((delta) => ({ type: "text-delta" as const, id: `t${i}`, delta })),
      { type: "text-end" as const, id: `t${i}` },
    ]),
    {
      type: "finish" as const,
      finishReason: "stop" as const,
      usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    },
  ];
  return new MockLanguageModelV2({ doStream: async () => ({ stream: simulateReadableStream({ chunks }) }) });
}

// The evals run against the local server, which uses the server key (ALLOW_SERVER_KEY=true).
function deps(m: MockLanguageModelV2): ChatDeps {
  const store = new MemoryManualStore({
    azul: { "meta.json": JSON.stringify(AZUL), "clean.md": "# Azul\n" },
  });
  return {
    store,
    retriever: new FullTextRetriever(store),
    modelFor: () => m,
    serverApiKey: "sk-ant-teste",
    llm: { provider: "anthropic", model: "mock", maxOutputTokens: 100 },
  };
}

/** fetch that hands the request to the route's REAL handler (same SSE format as production). */
function routeFetch(d: ChatDeps) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const f = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return handleChat(d, JSON.parse(String(init.body)));
  }) as unknown as typeof fetch;
  return { f, calls };
}

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  void errorSpy;
});

describe("askBot", () => {
  it("faz POST em <baseUrl>/api/chat com o corpo que o useChat manda", async () => {
    const { f, calls } = routeFetch(deps(model([["ok"]])));
    await askBot("azul", "Como se vence?", { baseUrl: "http://localhost:3100", fetch: f });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("http://localhost:3100/api/chat");
    expect(calls[0]!.init.method).toBe("POST");
    expect(new Headers(calls[0]!.init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({
      gameId: "azul",
      messages: [{ id: "1", role: "user", parts: [{ type: "text", text: "Como se vence?" }] }],
    });
  });

  it("baseUrl com barra no final não gera //", async () => {
    const { f, calls } = routeFetch(deps(model([["ok"]])));
    await askBot("azul", "?", { baseUrl: "http://localhost:3000/", fetch: f });
    expect(calls[0]!.url).toBe("http://localhost:3000/api/chat");
  });

  it("junta todos os pedaços do stream na ordem", async () => {
    const { f } = routeFetch(deps(model([["Vence quem ", "tiver mais ", "[PV]."]])));
    expect(await askBot("azul", "?", { baseUrl: "http://x", fetch: f })).toBe("Vence quem tiver mais [PV].");
  });

  it("junta várias partes de texto da mesma resposta", async () => {
    const { f } = routeFetch(deps(model([["Parte 1."], [" Parte 2."]])));
    expect(await askBot("azul", "?", { baseUrl: "http://x", fetch: f })).toBe("Parte 1. Parte 2.");
  });

  it("preserva quebras de linha, aspas e acentos do texto", async () => {
    const text = 'Linha 1\n\n- "item" é **ação**\n(Fonte: 1. Objetivo, p. 2)';
    const { f } = routeFetch(deps(model([[text]])));
    expect(await askBot("azul", "?", { baseUrl: "http://x", fetch: f })).toBe(text);
  });

  it("aguenta o SSE cortado no meio de uma linha entre pedaços da rede", async () => {
    const sse =
      'data: {"type":"start"}\n\n' +
      'data: {"type":"text-start","id":"a"}\n\n' +
      'data: {"type":"text-delta","id":"a","delta":"Olá, "}\n\n' +
      'data: {"type":"text-delta","id":"a","delta":"mundo"}\n\n' +
      'data: {"type":"text-end","id":"a"}\n\n' +
      "data: [DONE]\n\n";
    const enc = new TextEncoder();
    const pieces = [sse.slice(0, 50), sse.slice(50, 97), sse.slice(97)];
    const body = new ReadableStream({
      start(ctrl) {
        for (const p of pieces) ctrl.enqueue(enc.encode(p));
        ctrl.close();
      },
    });
    const f = (async () => new Response(body, { status: 200 })) as unknown as typeof fetch;
    expect(await askBot("azul", "?", { baseUrl: "http://x", fetch: f })).toBe("Olá, mundo");
  });

  it("HTTP de erro → lança com status e a mensagem da rota", async () => {
    const { f } = routeFetch(deps(model([["ok"]])));
    await expect(askBot("inexistente", "?", { baseUrl: "http://x", fetch: f })).rejects.toThrow(
      /^HTTP 404: Jogo não encontrado/,
    );
  });

  it("HTTP de erro sem JSON → lança com status", async () => {
    const f = (async () => new Response("<html>boom</html>", { status: 502 })) as unknown as typeof fetch;
    await expect(askBot("azul", "?", { baseUrl: "http://x", fetch: f })).rejects.toThrow(/^HTTP 502$/);
  });

  it("erro dentro do stream (ex.: 429) → lança com a mensagem amigável", async () => {
    const failing = new MockLanguageModelV2({
      doStream: async () => {
        throw new APICallError({
          message: "rate",
          url: "x",
          requestBodyValues: {},
          statusCode: 429,
          isRetryable: false,
        });
      },
    });
    const { f } = routeFetch(deps(failing));
    await expect(askBot("azul", "?", { baseUrl: "http://x", fetch: f })).rejects.toThrow(
      `stream: ${FRIENDLY_ERRORS.rateLimited}`,
    );
  });
});

// Phase R: the evals also measure latency (p50/p95) and input tokens in each retrieval mode.
describe("askBotMeasured", () => {
  it("devolve o texto, a latência medida aqui e os números que o servidor mandou no fim", async () => {
    let t = 1000;
    const now = () => (t += 250);
    const { f } = routeFetch(deps(model([["Vence ", "quem tiver mais"]])));
    const r = await askBotMeasured("azul", "Como se vence?", { baseUrl: "http://x", fetch: f, now });
    expect(r.text).toBe("Vence quem tiver mais");
    expect(r.latencyMs).toBe(250);
    expect(r.server).toEqual(
      expect.objectContaining({ inputTokens: 1, outputTokens: 1, retrievalMode: "full_context" }),
    );
  });

  it("passa adiante model, provider e answerStyle do metadata do servidor", async () => {
    const { f } = routeFetch(deps(model([["ok"]])));
    const r = await askBotMeasured("azul", "?", { baseUrl: "http://x", fetch: f });
    expect(r.model).toBe("mock"); // deps() runs the handler with llm.model "mock"
    expect(r.provider).toBe("anthropic");
    expect(r.answerStyle).toBe("control");
  });

  it("servidor sem metadados no fim → model, provider e answerStyle null", async () => {
    const sse = 'data: {"type":"text-delta","id":"t","delta":"oi"}\n\ndata: {"type":"finish"}\n\ndata: [DONE]\n\n';
    const f = (async () => new Response(sse, { status: 200 })) as unknown as typeof fetch;
    const r = await askBotMeasured("azul", "?", { baseUrl: "http://x", fetch: f });
    expect([r.model, r.provider, r.answerStyle]).toEqual([null, null, null]);
  });

  it("servidor sem metadados no fim → server null, texto igual", async () => {
    const sse = 'data: {"type":"text-delta","id":"t","delta":"oi"}\n\ndata: {"type":"finish"}\n\ndata: [DONE]\n\n';
    const f = (async () => new Response(sse, { status: 200 })) as unknown as typeof fetch;
    const r = await askBotMeasured("azul", "?", { baseUrl: "http://x", fetch: f });
    expect(r.text).toBe("oi");
    expect(r.server).toBeNull();
  });
});

// Stage 2: conversation cases. The earlier turns come written in the gabarito, so the run asks once.
describe("askBotMeasured · caso de conversa", () => {
  it("manda as perguntas e respostas anteriores antes da pergunta do caso", async () => {
    const { f, calls } = routeFetch(deps(model([["ok"]])));
    await askBotMeasured("azul", "E com 3?", { baseUrl: "http://x", fetch: f, before: [{ question: "Como vence com 2?", answer: "Com 40 pontos." }] });
    const text = (t: string) => [{ type: "text", text: t }];
    expect(JSON.parse(String(calls[0]!.init.body)).messages).toEqual([
      { id: "1", role: "user", parts: text("Como vence com 2?") },
      { id: "2", role: "assistant", parts: text("Com 40 pontos.") },
      { id: "3", role: "user", parts: text("E com 3?") },
    ]);
  });
});
