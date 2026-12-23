import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import type { Retriever } from "@/lib/core/retriever";
import { USER_KEY, azulStore, sseChunks, textModel } from "../../helpers/chat";

// Stage 2 (RAG): the route hands the whole manual over as the fallback, and only in rag mode.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));
const { POST } = await import("@/app/api/chat/route");

const RAG_ENV = {
  RETRIEVER: "vector",
  RETRIEVAL_MODE: "rag",
  DATABASE_URL: "postgresql://u:p@h/db",
  EMBEDDINGS_API_KEY: "sk-emb-0000",
};
const brokenSearch: Retriever = {
  stablePerGame: false,
  getContext: async () => { throw new Error("banco fora"); },
};

function post() {
  return POST(
    new Request("https://easyboardgame.example/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json", "x-llm-key": USER_KEY, "x-forwarded-for": "203.0.113.9" },
      body: JSON.stringify({ gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }] }),
    }),
  );
}

beforeEach(() => {
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("POST /api/chat · modo rag", () => {
  it("busca fora do ar → responde com o manual inteiro", async () => {
    const c = buildContainer(parseEnv(RAG_ENV), azulStore());
    const allowed = { hit: async () => ({ allowed: true, retryAfterSeconds: 0 }) };
    current = { ...c, modelFor: () => textModel(), retrieval: { ...c.retrieval, rag: { retriever: brokenSearch, limiter: allowed } } };
    const res = await post();
    expect(res.status).toBe(200);
    const meta = (await sseChunks(res)).find((x) => x.type === "finish")?.messageMetadata as Record<string, unknown>;
    expect(meta.retrievalMode).toBe("full_context");
  });

  it("no manual inteiro, o limite de teste (E2E_QUESTION_LIMIT) continua bloqueando com 429", async () => {
    current = { ...buildContainer(parseEnv({ E2E_QUESTION_LIMIT: "1" }), azulStore()), modelFor: () => textModel() };
    await (await post()).text();
    expect((await post()).status).toBe(429);
  });
});

describe("buildContainer · limite do RAG nas medições locais", () => {
  it("E2E_QUESTION_LIMIT troca o contador do banco por um na memória, com esse limite", async () => {
    const limiter = buildContainer(parseEnv({ ...RAG_ENV, E2E_QUESTION_LIMIT: "2" }), azulStore()).retrieval.rag!.limiter;
    const results = [];
    for (let i = 0; i < 3; i++) results.push((await limiter.hit("203.0.113.7")).allowed);
    expect(results).toEqual([true, true, false]);
  });
});
