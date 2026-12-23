import { describe, expect, it } from "vitest";
import { posthogFlags } from "@/lib/server/flags";
import { chooseRetrieval, retrievalModeOf, type RetrievalMode } from "@/lib/server/retrieval-mode";
import type { RateLimiter } from "@/lib/core/ports";
import type { Retriever } from "@/lib/core/retriever";

// Phase R: the retrieval_mode flag (PostHog, read on the server) picks, per visitor, between the
// whole manual (full_context) and RAG. Anything wrong with PostHog → full_context, never an error.

const HOST = "https://eu.i.posthog.com";
const KEY = "phc_teste";

type Call = { url: string; body: Record<string, unknown> };

/** Fake fetch: records calls and answers with the given JSON (or status / error). */
function fakeFetch(answer: { json?: unknown; status?: number; error?: Error; text?: string }) {
  const calls: Call[] = [];
  const fn = async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
    if (answer.error) throw answer.error;
    const body = answer.text ?? JSON.stringify(answer.json ?? {});
    return new Response(body, { status: answer.status ?? 200, headers: { "content-type": "application/json" } });
  };
  return { fn: fn as typeof fetch, calls };
}

const flagResponse = (flag: Record<string, unknown> | undefined) => ({
  flags: flag ? { retrieval_mode: { key: "retrieval_mode", ...flag } } : {},
  errorsWhileComputingFlags: false,
});

/** What the container wires: the PostHog flag reader plus retrievalModeOf. */
function retrievalFlag(opts: Parameters<typeof posthogFlags>[0]): (distinctId: string) => Promise<RetrievalMode> {
  const flags = posthogFlags(opts);
  return async (distinctId) => retrievalModeOf(await flags(distinctId));
}

describe("posthogFlags + retrievalModeOf", () => {
  it("pergunta ao /flags?v=2 com a chave pública e o id; variante rag → rag", async () => {
    const f = fakeFetch({ json: flagResponse({ enabled: true, variant: "rag" }) });
    const flag = retrievalFlag({ host: HOST, key: KEY, fetch: f.fn });
    expect(await flag("anon_1")).toBe("rag");
    expect(f.calls).toEqual([{ url: `${HOST}/flags?v=2`, body: { api_key: KEY, distinct_id: "anon_1" } }]);
  });

  it.each([
    ["variante full_context", flagResponse({ enabled: true, variant: "full_context" })],
    ["flag desligada", flagResponse({ enabled: false })],
    ["flag desligada, mesmo com variante rag", flagResponse({ enabled: false, variant: "rag" })],
    ["flag booleana sem variante", flagResponse({ enabled: true })],
    ["flag inexistente", flagResponse(undefined)],
    ["cota do PostHog estourada", { flags: {}, quotaLimited: ["feature_flags"] }],
    ["variante desconhecida", flagResponse({ enabled: true, variant: "RAG" })],
  ])("%s → full_context", async (_name, json) => {
    const flag = retrievalFlag({ host: HOST, key: KEY, fetch: fakeFetch({ json }).fn });
    expect(await flag("anon_1")).toBe("full_context");
  });

  it.each([
    ["HTTP 500", { status: 500, json: { error: "x" } }],
    ["rede fora", { error: new Error("ECONNRESET") }],
    ["resposta que não é JSON", { text: "<html>" }],
  ])("%s → full_context, sem lançar erro", async (_name, answer) => {
    const flag = retrievalFlag({ host: HOST, key: KEY, fetch: fakeFetch(answer).fn });
    expect(await flag("anon_1")).toBe("full_context");
  });

  it("PostHog lento demais → full_context no tempo limite", async () => {
    const hanging = ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => reject(new Error("aborted")));
      })) as typeof fetch;
    const flag = retrievalFlag({ host: HOST, key: KEY, fetch: hanging, timeoutMs: 20 });
    const started = Date.now();
    expect(await flag("anon_1")).toBe("full_context");
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it("guarda a resposta por id durante o TTL (uma chamada ao PostHog por visitante, não por pergunta)", async () => {
    let clock = 0;
    const f = fakeFetch({ json: flagResponse({ enabled: true, variant: "rag" }) });
    const flag = retrievalFlag({ host: HOST, key: KEY, fetch: f.fn, cacheMs: 60_000, now: () => clock });
    await flag("anon_1");
    await flag("anon_1");
    await flag("anon_2");
    expect(f.calls.map((c) => c.body.distinct_id)).toEqual(["anon_1", "anon_2"]);
    clock = 60_001;
    expect(await flag("anon_1")).toBe("rag");
    expect(f.calls).toHaveLength(3);
  });
});

// ---------- chooseRetrieval ----------

const full: Retriever = { getContext: async () => [] };
const rag: Retriever = { stablePerGame: false, getContext: async () => [] };
const limiter: RateLimiter = { hit: async () => ({ allowed: true, retryAfterSeconds: 0 }) };

function recordingFlag(mode: RetrievalMode) {
  const ids: string[] = [];
  return { ids, flag: async (id: string) => (ids.push(id), mode) };
}

// Phase 7 (M7): the route computes the anonymous id once and passes it in. What the id is made of
// (session, IP, secret) is tested in tests/lib/server/flags.test.ts.
const VISITOR = "anon_0123456789abcdef0123456789abcdef";

describe("chooseRetrieval", () => {
  it("sem RAG configurado → manual inteiro, sem limite e sem perguntar ao PostHog", async () => {
    const r = recordingFlag("rag");
    const choice = await chooseRetrieval({ full, flag: r.flag }, VISITOR);
    expect(choice).toEqual({ mode: "full_context", retriever: full });
    expect(r.ids).toEqual([]);
  });

  it("flag diz rag → retriever RAG com o limite por IP", async () => {
    const r = recordingFlag("rag");
    const choice = await chooseRetrieval({ full, rag: { retriever: rag, limiter }, flag: r.flag }, VISITOR);
    expect(choice).toEqual({ mode: "rag", retriever: rag, embeddingLimiter: limiter });
  });

  it("flag diz full_context → manual inteiro, sem gastar cota", async () => {
    const r = recordingFlag("full_context");
    const choice = await chooseRetrieval({ full, rag: { retriever: rag, limiter }, flag: r.flag }, VISITOR);
    expect(choice).toEqual({ mode: "full_context", retriever: full });
  });

  it("o PostHog recebe exatamente o id anônimo que a rota calculou", async () => {
    const r = recordingFlag("rag");
    const opts = { full, rag: { retriever: rag, limiter }, flag: r.flag };
    await chooseRetrieval(opts, VISITOR);
    await chooseRetrieval(opts, "anon_outro");
    expect(r.ids).toEqual([VISITOR, "anon_outro"]);
  });

  it("PostHog fora (sem flag) → manual inteiro", async () => {
    const choice = await chooseRetrieval({ full, rag: { retriever: rag, limiter } }, VISITOR);
    expect(choice).toEqual({ mode: "full_context", retriever: full });
  });

  it("RETRIEVAL_MODE fixa o modo (evals, local) e ignora a flag", async () => {
    const r = recordingFlag("full_context");
    const base = { full, rag: { retriever: rag, limiter }, flag: r.flag };
    expect(await chooseRetrieval({ ...base, forced: "rag" }, VISITOR)).toEqual({
      mode: "rag",
      retriever: rag,
      embeddingLimiter: limiter,
    });
    expect(await chooseRetrieval({ ...base, forced: "full_context" }, VISITOR)).toEqual({
      mode: "full_context",
      retriever: full,
    });
    expect(r.ids).toEqual([]);
  });
});

// Phase R: a lesson from scratch needs almost the whole manual, so it never goes to RAG.
describe("chooseRetrieval · aula do zero vai sempre com o manual inteiro", () => {
  const base = { full, rag: { retriever: rag, limiter } };

  it("modo rag + pedido de aula → manual inteiro, sem gastar cota", async () => {
    expect(await chooseRetrieval({ ...base, forced: "rag" }, VISITOR, "Me ensina a jogar do zero")).toEqual({
      mode: "full_context",
      retriever: full,
    });
  });

  it("modo rag + pergunta pontual → RAG com o limite", async () => {
    expect(await chooseRetrieval({ ...base, forced: "rag" }, VISITOR, "Posso atirar duas vezes?")).toEqual({
      mode: "rag",
      retriever: rag,
      embeddingLimiter: limiter,
    });
  });

  it("pedido de aula nem pergunta ao PostHog (a resposta seria a mesma)", async () => {
    const r = recordingFlag("rag");
    const choice = await chooseRetrieval({ ...base, flag: r.flag }, VISITOR, "Teach me to play");
    expect(choice).toEqual({ mode: "full_context", retriever: full });
    expect(r.ids).toEqual([]);
  });
});

// Stage 2: only large manuals approved in the evals go to RAG (lib/core/rag-games.ts). The flag stays
// as the off switch for them.
describe("chooseRetrieval · regra do jogo (tamanho e aprovação)", () => {
  function setup(allowed: boolean, flagMode: RetrievalMode = "rag") {
    const asked: string[] = [];
    const r = recordingFlag(flagMode);
    const opts = { full, rag: { retriever: rag, limiter }, flag: r.flag, ragAllowed: async (id: string) => (asked.push(id), allowed) };
    return { opts, asked, flagIds: r.ids };
  }
  const FULL = { mode: "full_context", retriever: full };
  const RAG = { mode: "rag", retriever: rag, embeddingLimiter: limiter };

  it("jogo fora da regra → manual inteiro, sem perguntar ao PostHog", async () => {
    const s = setup(false);
    expect(await chooseRetrieval(s.opts, VISITOR, "Posso atirar?", "coup")).toEqual(FULL);
    expect(s.asked).toEqual(["coup"]);
    expect(s.flagIds).toEqual([]);
  });

  it("jogo dentro da regra → quem decide é a flag", async () => {
    const on = setup(true);
    expect(await chooseRetrieval(on.opts, VISITOR, "Posso atirar?", "rainbow-six-siege")).toEqual(RAG);
    const off = setup(true, "full_context");
    expect(await chooseRetrieval(off.opts, VISITOR, "Posso atirar?", "rainbow-six-siege")).toEqual(FULL);
    expect(off.flagIds).toEqual([VISITOR]);
  });

  it("RETRIEVAL_MODE=rag (evals) vale mesmo fora da regra: é assim que um jogo novo é medido", async () => {
    const s = setup(false);
    expect(await chooseRetrieval({ ...s.opts, forced: "rag" }, VISITOR, "Posso atirar?", "coup")).toEqual(RAG);
  });

  it("aula do zero continua com o manual inteiro, mesmo num jogo dentro da regra", async () => {
    expect(await chooseRetrieval(setup(true).opts, VISITOR, "Me ensina a jogar", "rainbow-six-siege")).toEqual(FULL);
  });
});

// Stage 2: in a conversation, RAG took back right answers when their rule wasn't among the parts found
// (2026-12-23). The first question goes to RAG; the next ones get the whole manual.
describe("chooseRetrieval · continuação de conversa vai sempre com o manual inteiro", () => {
  const FULL = { mode: "full_context", retriever: full };

  it("continuação → manual inteiro, sem perguntar ao PostHog; a primeira pergunta → RAG", async () => {
    const r = recordingFlag("rag");
    const opts = { full, rag: { retriever: rag, limiter }, flag: r.flag, ragAllowed: async () => true };
    expect(await chooseRetrieval(opts, VISITOR, "E se ele atirar?", "rainbow-six-siege", true)).toEqual(FULL);
    expect(r.ids).toEqual([]);
    expect((await chooseRetrieval(opts, VISITOR, "E se ele atirar?", "rainbow-six-siege", false)).mode).toBe("rag");
  });

  it("vale também com RETRIEVAL_MODE=rag: o eval mede o que o site faz", async () => {
    const opts = { full, rag: { retriever: rag, limiter }, forced: "rag" as const };
    expect(await chooseRetrieval(opts, VISITOR, "E se ele atirar?", "rainbow-six-siege", true)).toEqual(FULL);
  });
});
