import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { ManualInvalidError } from "@/lib/core/errors";
import type { RateLimiter } from "@/lib/core/ports";
import type { Retriever } from "@/lib/core/retriever";
import type { GenerationRecord } from "@/lib/server/llm-telemetry";
import { PARTIAL_MANUAL_NOTE } from "@/lib/core/context";
import { MemoryManualStore } from "../../helpers/memory-manual-store";
import { AZUL, AZUL_MANUAL, SERVER_KEY, llmConfig, sseChunks, textModel } from "../../helpers/chat";

// Stage 2 (RAG in production): the search depends on OpenAI, the database and an hourly limit. When any
// of them fails, the person still gets an answer, from the whole manual, never an error screen.

const allow: RateLimiter = { hit: async () => ({ allowed: true, retryAfterSeconds: 0 }) };
const block: RateLimiter = { hit: async () => ({ allowed: false, retryAfterSeconds: 60 }) };
const brokenLimiter: RateLimiter = { hit: async () => { throw new Error("banco fora"); } };
const never = () => new Promise<never>(() => {});

/** RAG retriever (the port) with a scripted search. */
function ragRetriever(search: (q: string) => Promise<string>) {
  const questions: string[] = [];
  const retriever: Retriever = {
    stablePerGame: false,
    async getContext(question) {
      questions.push(question);
      return [{ id: "azul#1", gameId: "azul", source: "1. Objetivo (p. 2)", text: await search(question) }];
    },
  };
  return { retriever, questions };
}

function setup(opts: {
  search?: (q: string) => Promise<string>;
  limiter?: RateLimiter;
  fallback?: boolean;
  files?: Record<string, string>;
  timeoutMs?: number;
}) {
  const store = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": AZUL_MANUAL, ...opts.files } });
  const rag = ragRetriever(opts.search ?? (async () => "TRECHO DA BUSCA"));
  const model = textModel();
  const records: GenerationRecord[] = [];
  const deps: ChatDeps = {
    store,
    retriever: rag.retriever,
    ...(opts.fallback === false ? {} : { fallbackRetriever: new FullTextRetriever(store) }),
    embeddingLimiter: opts.limiter ?? allow,
    ...(opts.timeoutMs === undefined ? {} : { searchTimeoutMs: opts.timeoutMs }),
    llm: llmConfig(),
    serverApiKey: SERVER_KEY,
    modelFor: () => model,
    recordGeneration: (r) => void records.push(r),
  };
  return { deps, model, records, questions: rag.questions };
}

const ask = (deps: ChatDeps, text = "Como vence?") =>
  handleChat(deps, { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text }] }] }, null, "203.0.113.7");

/** What reached the model, and the mode the answer reported to the browser and to the trace. */
async function outcome(s: ReturnType<typeof setup>, res: Response) {
  const chunks = await sseChunks(res);
  const meta = chunks.find((c) => c.type === "finish")?.messageMetadata as Record<string, unknown>;
  const prompt = s.model.doStreamCalls[0]!.prompt;
  const system = prompt.filter((m) => m.role === "system");
  return {
    wholeManual: system.some((m) => m.content.includes(AZUL_MANUAL)),
    searchChunk: system.some((m) => m.content.includes("TRECHO DA BUSCA")),
    partialNote: system.some((m) => m.content === PARTIAL_MANUAL_NOTE),
    // The Anthropic cache breakpoint sits on the manual only when it is the whole, stable manual.
    cachedMessage: system.findIndex((m) => m.providerOptions !== undefined),
    mode: meta.retrievalMode,
    traceMode: s.records[0]?.retrievalMode,
    chunkIds: s.records[0]?.chunkIds,
  };
}

const WHOLE = {
  wholeManual: true,
  searchChunk: false,
  partialNote: false,
  cachedMessage: 1,
  mode: "full_context",
  traceMode: "full_context",
  chunkIds: ["azul#full"],
};

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

describe("RAG com reserva · o manual inteiro responde quando a busca falha", () => {
  it("busca funcionando: usa os trechos, não o manual inteiro", async () => {
    const s = setup({});
    expect(await outcome(s, await ask(s.deps))).toEqual({
      wholeManual: false,
      searchChunk: true,
      partialNote: true,
      cachedMessage: 0,
      mode: "rag",
      traceMode: "rag",
      chunkIds: ["azul#1"],
    });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it.each([
    ["embedding ou banco com erro", async () => { throw new Error("503 da OpenAI"); }],
    ["jogo que não foi indexado", async () => { throw new ManualInvalidError("azul", "sem trechos"); }],
  ])("%s → manual inteiro", async (_name, search) => {
    const s = setup({ search });
    const res = await ask(s.deps);
    expect(res.status).toBe(200);
    expect(await outcome(s, res)).toEqual(WHOLE);
  });

  it("busca que não responde → manual inteiro no tempo limite", async () => {
    const s = setup({ search: never, timeoutMs: 20 });
    const res = await ask(s.deps);
    expect(res.status).toBe(200);
    expect(await outcome(s, res)).toEqual(WHOLE);
  });

  it.each([
    ["contador do limite fora do ar", brokenLimiter, undefined],
    ["contador que não responde", { hit: never } as RateLimiter, 20],
    ["limite por hora atingido", block, undefined],
  ])("%s → manual inteiro, sem gastar embedding", async (_name, limiter, timeoutMs) => {
    const s = setup({ limiter, timeoutMs });
    const res = await ask(s.deps);
    expect(res.status).toBe(200);
    expect(await outcome(s, res)).toEqual(WHOLE);
    expect(s.questions).toEqual([]);
  });

  it("a falha vai para o log, sem a chave e sem a pergunta", async () => {
    const s = setup({ search: async (q) => { throw new Error(`falhou com ${SERVER_KEY}`, { cause: q }); } });
    await (await ask(s.deps, "pergunta secreta")).text();
    const logged = errorSpy.mock.calls.flat().map(String).join(" ");
    expect(logged).toContain("busca");
    expect(logged).toContain("falhou com [chave]");
    expect(logged).not.toContain(SERVER_KEY);
    expect(logged).not.toContain("pergunta secreta");
  });

  it("sem reserva configurada, a falha continua sendo erro", async () => {
    const s = setup({ search: async () => { throw new Error("x"); }, fallback: false });
    const res = await ask(s.deps);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ code: "internal_error" });
  });

  it("se o manual inteiro também estiver quebrado, o erro é o do manual", async () => {
    const s = setup({ search: async () => { throw new Error("x"); }, files: { "clean.md": "  " } });
    const res = await ask(s.deps);
    expect(res.status).toBe(500);
    expect(await res.json()).toMatchObject({ code: "manual_unavailable" });
    expect(s.model.doStreamCalls).toEqual([]);
  });

  it("jogo inexistente continua 404, com ou sem reserva", async () => {
    const s = setup({});
    const res = await handleChat(
      s.deps,
      { gameId: "nao-existe", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Oi?" }] }] },
      null,
      "203.0.113.7",
    );
    expect(res.status).toBe(404);
    expect(s.questions).toEqual([]);
  });
});

describe("RAG com outros nomes · a busca recebe o termo do manual", () => {
  const files = { "outros-nomes.json": '[{"termo":"Objetivo","nomes":["meta"]}]' };

  it("nome da lista: a busca leva o termo; o modelo recebe a pergunta como foi escrita", async () => {
    const s = setup({ files });
    await (await ask(s.deps, "Qual é a meta?")).text();
    expect(s.questions).toEqual(["Qual é a meta?\nObjetivo"]);
    expect(s.model.doStreamCalls[0]!.prompt.at(-1)).toEqual({ role: "user", content: [{ type: "text", text: "Qual é a meta?" }] });
  });

  it("sem lista: a busca recebe a pergunta como foi escrita", async () => {
    const s = setup({});
    await (await ask(s.deps, "Qual é a meta?")).text();
    expect(s.questions).toEqual(["Qual é a meta?"]);
  });
});

describe("RAG numa conversa · a busca leva também a pergunta anterior", () => {
  const talk = (deps: ChatDeps, ...texts: string[]) =>
    handleChat(
      deps,
      { gameId: "azul", messages: texts.map((text, i) => ({ id: `m${i}`, role: i % 2 ? "assistant" : "user", parts: [{ type: "text", text }] })) },
      null,
      "203.0.113.7",
    );

  it("a busca recebe as duas perguntas, sem a resposta; o modelo recebe a conversa como foi escrita", async () => {
    const s = setup({});
    await (await talk(s.deps, "O que o Mute faz?", "RESPOSTA DO BOT", "E se ele estiver ferido?")).text();
    expect(s.questions).toEqual(["E se ele estiver ferido?\nO que o Mute faz?"]);
    const said = s.model.doStreamCalls[0]!.prompt.filter((m) => m.role !== "system");
    expect(said.map((m) => (m.content as { text: string }[])[0]!.text)).toEqual(["O que o Mute faz?", "RESPOSTA DO BOT", "E se ele estiver ferido?"]);
  });

  it("nome da lista na pergunta anterior → o termo do manual também vai", async () => {
    const s = setup({ files: { "outros-nomes.json": '[{"termo":"Objetivo","nomes":["meta"]}]' } });
    await (await talk(s.deps, "Qual é a meta?", "x", "E com 2 jogadores?")).text();
    expect(s.questions).toEqual(["E com 2 jogadores?\nQual é a meta?\nObjetivo"]);
  });
});
