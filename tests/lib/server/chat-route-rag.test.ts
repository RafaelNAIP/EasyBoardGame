import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import type { Retriever } from "@/lib/core/retriever";
import { AZUL, AZUL_MANUAL, USER_KEY, azulStore, sseChunks, textModel } from "../../helpers/chat";
import { MemoryManualStore } from "../../helpers/memory-manual-store";
import { MemoryUsageStore } from "../../helpers/usage-store";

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

// Stage 2: which requests of the site reach RAG, with the real container rule (size + approved list) and
// the flag on. The free test follows the same choice (user's decision of 2026-12-23).
describe("POST /api/chat · quem usa o RAG com a flag ligada", () => {
  const SIEGE = "rainbow-six-siege";
  const ORIGIN = "https://easyboardgame.example";
  const FREE_ENV = { FREE_API_KEY: "sk-ant-free-key-0000", FREE_TIER_SECRET: "f".repeat(32) };
  const { RETRIEVAL_MODE: _fixed, ...FLAG_ENV } = RAG_ENV;
  let usage: MemoryUsageStore;
  let searches: string[];
  let model: ReturnType<typeof textModel>;

  function site(opts: { flag?: "rag" | "full_context"; search?: () => Promise<never>; allowed?: boolean; siegeChars?: number } = {}) {
    const store = new MemoryManualStore({
      azul: { "meta.json": JSON.stringify(AZUL), "clean.md": AZUL_MANUAL },
      [SIEGE]: {
        "meta.json": JSON.stringify({ ...AZUL, id: SIEGE, name: "Siege" }),
        "clean.md": `# Siege\n\n## 1. Objetivo (p. 2)\nMANUAL INTEIRO ${"x".repeat(opts.siegeChars ?? 60_000)}\n`,
      },
    });
    const c = buildContainer(parseEnv({ ...FLAG_ENV, ...FREE_ENV }), store);
    usage = new MemoryUsageStore();
    searches = [];
    model = textModel();
    const retriever: Retriever = {
      stablePerGame: false,
      getContext: async (question, gameId) => {
        searches.push(question);
        return opts.search ? opts.search() : [{ id: `${gameId}#1`, gameId, source: "1. Objetivo (p. 2)", text: "PARTE DA BUSCA" }];
      },
    };
    const limiter = { hit: async () => ({ allowed: opts.allowed ?? true, retryAfterSeconds: 0 }) };
    current = {
      ...c,
      modelFor: () => model,
      retrieval: { ...c.retrieval, rag: { retriever, limiter }, flag: async () => opts.flag ?? "rag" },
      free: { ...c.free!, usage },
    };
  }

  async function ask(gameId: string, opts: { key?: string; text?: string; before?: string[] } = {}) {
    const res = await POST(
      new Request(`${ORIGIN}/api/chat`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          host: "easyboardgame.example",
          origin: ORIGIN,
          "x-forwarded-for": "203.0.113.9",
          ...(opts.key ? { "x-llm-key": opts.key } : {}),
        },
        body: JSON.stringify({
          gameId,
          messages: [...(opts.before ?? []), opts.text ?? "Como vence?"].map((text, i) => ({
            id: `u${i + 1}`,
            role: i % 2 ? "assistant" : "user",
            parts: [{ type: "text", text }],
          })),
        }),
      }),
    );
    expect(res.status).toBe(200);
    const meta = (await sseChunks(res)).find((x) => x.type === "finish")?.messageMetadata as Record<string, unknown>;
    const system = JSON.stringify(model.doStreamCalls[0]!.prompt.filter((m) => m.role === "system"));
    return {
      mode: meta.retrievalMode,
      free: meta.free !== undefined,
      part: system.includes("PARTE DA BUSCA"),
      whole: system.includes("MANUAL INTEIRO"),
    };
  }
  /** What the free test reserved of the site's month, in micro-dollars. */
  const reserved = () => {
    const call = usage.of("reserve")[0];
    if (call?.op !== "reserve") throw new Error("sem reserva");
    return call.counters.at(-1)!.amount;
  };

  it.each([
    ["chave própria", USER_KEY],
    ["teste grátis", undefined],
  ])("%s no 6: Siege → RAG", async (_name, key) => {
    site();
    expect(await ask(SIEGE, { key })).toEqual({ mode: "rag", free: key === undefined, part: true, whole: false });
    expect(searches).toEqual(["Como vence?"]);
  });

  it.each([
    ["chave própria", USER_KEY],
    ["teste grátis", undefined],
  ])("%s num jogo pequeno → manual inteiro, sem busca", async (_name, key) => {
    site();
    expect(await ask("azul", { key })).toMatchObject({ mode: "full_context", part: false });
    expect(searches).toEqual([]);
  });

  it("a regra é a do tamanho: o mesmo jogo com manual curto volta para o manual inteiro", async () => {
    site({ siegeChars: 1000 });
    expect(await ask(SIEGE)).toEqual({ mode: "full_context", free: true, part: false, whole: true });
  });

  it.each([
    ["chave própria", USER_KEY],
    ["teste grátis", undefined],
  ])("%s: da segunda pergunta em diante → manual inteiro, sem busca", async (_name, key) => {
    site();
    const before = ["O que faz a granada flash?", "Deixa os agentes Atordoados."];
    expect(await ask(SIEGE, { key, before, text: "E se ele atirar assim?" })).toEqual({
      mode: "full_context", free: key === undefined, part: false, whole: true,
    });
    expect(searches).toEqual([]);
  });

  it("teste grátis com a flag desligada, ou pedindo uma aula do zero → manual inteiro", async () => {
    site({ flag: "full_context" });
    expect(await ask(SIEGE)).toMatchObject({ mode: "full_context", whole: true });
    site();
    expect(await ask(SIEGE, { text: "Me ensina a jogar" })).toMatchObject({ mode: "full_context", whole: true });
    expect(searches).toEqual([]);
  });

  it("teste grátis com a busca fora do ar → manual inteiro, e a reserva cobre o manual inteiro", async () => {
    site();
    await ask(SIEGE);
    const small = reserved();
    site({ search: async () => { throw new Error("banco fora"); } });
    expect(await ask(SIEGE)).toEqual({ mode: "full_context", free: true, part: false, whole: true });
    // 60,000 characters at 2 per token, billed as a cache write: about 3,750 micro-dollars more.
    expect(reserved() - small).toBeGreaterThan(3_600);
    expect(usage.of("reserve")).toHaveLength(1);
  });

  it("teste grátis acima do limite de buscas por hora → manual inteiro, sem gastar embedding", async () => {
    site({ allowed: false });
    expect(await ask(SIEGE)).toMatchObject({ mode: "full_context", whole: true });
    expect(searches).toEqual([]);
  });
});
