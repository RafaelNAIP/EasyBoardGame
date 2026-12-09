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

describe("chooseRetrieval", () => {
  it("sem RAG configurado → manual inteiro, sem limite e sem perguntar ao PostHog", async () => {
    const r = recordingFlag("rag");
    const choice = await chooseRetrieval({ full, flag: r.flag, secret: "s" }, "203.0.113.7");
    expect(choice).toEqual({ mode: "full_context", retriever: full });
    expect(r.ids).toEqual([]);
  });

  it("flag diz rag → retriever RAG com o limite por IP", async () => {
    const r = recordingFlag("rag");
    const choice = await chooseRetrieval({ full, rag: { retriever: rag, limiter }, flag: r.flag, secret: "s" }, "203.0.113.7");
    expect(choice).toEqual({ mode: "rag", retriever: rag, embeddingLimiter: limiter });
  });

  it("flag diz full_context → manual inteiro, sem gastar cota", async () => {
    const r = recordingFlag("full_context");
    const choice = await chooseRetrieval({ full, rag: { retriever: rag, limiter }, flag: r.flag, secret: "s" }, "203.0.113.7");
    expect(choice).toEqual({ mode: "full_context", retriever: full });
  });

  it("o PostHog recebe um id anônimo estável, nunca o IP", async () => {
    const r = recordingFlag("rag");
    const opts = { full, rag: { retriever: rag, limiter }, flag: r.flag, secret: "s" };
    await chooseRetrieval(opts, "203.0.113.7");
    await chooseRetrieval(opts, "203.0.113.7");
    await chooseRetrieval(opts, "198.51.100.2");
    const [a, b, c] = r.ids;
    expect(a).toMatch(/^anon_[0-9a-f]{32}$/);
    expect(a).not.toContain("203.0.113.7");
    expect(b).toBe(a);
    expect(c).not.toBe(a);
    await chooseRetrieval({ ...opts, secret: "outro" }, "203.0.113.7");
    expect(r.ids[3]).not.toBe(a);
  });

  it("sem IP: id do balde 'unknown'", async () => {
    const r = recordingFlag("rag");
    const opts = { full, rag: { retriever: rag, limiter }, flag: r.flag, secret: "s" };
    await chooseRetrieval(opts, null);
    await chooseRetrieval(opts, "unknown");
    expect(r.ids[0]).toBe(r.ids[1]);
  });

  it("PostHog fora (sem flag) → manual inteiro", async () => {
    const choice = await chooseRetrieval({ full, rag: { retriever: rag, limiter }, secret: "s" }, "203.0.113.7");
    expect(choice).toEqual({ mode: "full_context", retriever: full });
  });

  it("RETRIEVAL_MODE fixa o modo (evals, local) e ignora a flag", async () => {
    const r = recordingFlag("full_context");
    const base = { full, rag: { retriever: rag, limiter }, flag: r.flag, secret: "s" };
    expect(await chooseRetrieval({ ...base, forced: "rag" }, "203.0.113.7")).toEqual({
      mode: "rag",
      retriever: rag,
      embeddingLimiter: limiter,
    });
    expect(await chooseRetrieval({ ...base, forced: "full_context" }, "203.0.113.7")).toEqual({
      mode: "full_context",
      retriever: full,
    });
    expect(r.ids).toEqual([]);
  });
});

// Phase R: a lesson from scratch needs almost the whole manual, so it never goes to RAG.
describe("chooseRetrieval · aula do zero vai sempre com o manual inteiro", () => {
  const base = { full, rag: { retriever: rag, limiter }, secret: "s" };

  it("modo rag + pedido de aula → manual inteiro, sem gastar cota", async () => {
    expect(await chooseRetrieval({ ...base, forced: "rag" }, "203.0.113.7", "Me ensina a jogar do zero")).toEqual({
      mode: "full_context",
      retriever: full,
    });
  });

  it("modo rag + pergunta pontual → RAG com o limite", async () => {
    expect(await chooseRetrieval({ ...base, forced: "rag" }, "203.0.113.7", "Posso atirar duas vezes?")).toEqual({
      mode: "rag",
      retriever: rag,
      embeddingLimiter: limiter,
    });
  });

  it("pedido de aula nem pergunta ao PostHog (a resposta seria a mesma)", async () => {
    const r = recordingFlag("rag");
    const choice = await chooseRetrieval({ ...base, flag: r.flag }, "203.0.113.7", "Teach me to play");
    expect(choice).toEqual({ mode: "full_context", retriever: full });
    expect(r.ids).toEqual([]);
  });
});

// Phase X: with a session id the flag follows the conversation, not the IP.
describe("chooseRetrieval · id de sessão", () => {
  const base = () => {
    const r = recordingFlag("rag");
    return { r, opts: { full, rag: { retriever: rag, limiter }, flag: r.flag, secret: "s" } };
  };

  it("mesma sessão em IPs diferentes → mesmo id para o PostHog (a conversa não troca de variante)", async () => {
    const { r, opts } = base();
    await chooseRetrieval(opts, "203.0.113.7", "Posso atirar?", "sessao-aaaaaaaaaaaa");
    await chooseRetrieval(opts, "198.51.100.2", "E correr?", "sessao-aaaaaaaaaaaa");
    expect(r.ids[0]).toBe(r.ids[1]);
  });

  it("sessões diferentes no mesmo IP → ids diferentes", async () => {
    const { r, opts } = base();
    await chooseRetrieval(opts, "203.0.113.7", "Posso atirar?", "sessao-aaaaaaaaaaaa");
    await chooseRetrieval(opts, "203.0.113.7", "Posso atirar?", "sessao-bbbbbbbbbbbb");
    expect(r.ids[0]).not.toBe(r.ids[1]);
  });

  it("o id é anônimo: nem a sessão nem o IP aparecem, e sessão 'x' não colide com IP 'x'", async () => {
    const { r, opts } = base();
    await chooseRetrieval(opts, "203.0.113.7", "q", "203.0.113.7");
    await chooseRetrieval(opts, "203.0.113.7", "q", null);
    expect(r.ids[0]).toMatch(/^anon_[0-9a-f]{32}$/);
    expect(r.ids[0]).not.toContain("203.0.113.7");
    expect(r.ids[0]).not.toBe(r.ids[1]);
  });
});
