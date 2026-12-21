import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { answerChat, type ChatDeps } from "@/lib/server/chat-handler";
import { parseChatRequest } from "@/lib/server/chat-request";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import type { Retriever } from "@/lib/core/retriever";
import { buildSystemPrompt } from "@/lib/core/prompt";
import { formatManualBlock } from "@/lib/core/context";
import { freeWorstCase } from "@/lib/core/free-input";
import { FREE_RESERVE_TIMEOUT_MS } from "@/lib/core/limits";
import { FREE_BLOCK_REASONS, freeBlockMessage, friendlyErrors } from "@/lib/llm/friendly-errors";
import type { GenerationRecord } from "@/lib/server/llm-telemetry";
import { planFreeTier } from "@/lib/core/free-tier";
import { AZUL, AZUL_MANUAL, USER_KEY, azulStore, flush, llmConfig, sseChunks } from "../../helpers/chat";
import { MemoryManualStore } from "../../helpers/memory-manual-store";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G2: the free test inside the chat route. Fake model and fake UsageStore: no paid call.
// Order: body → game → manual → messages → RESERVE → model. The reservation is closed by
// settle (finished, refusal and cut included), release (provider error before any content) or
// left as is (error mid-answer, page closed).

const FREE_KEY = "sk-ant-free-key-0000-SECRET";
const T0 = Date.parse("2026-12-19T15:00:00Z");
const DAY_END = new Date("2026-12-20T03:00:00Z");
const MONTH_END = new Date("2027-01-01T03:00:00Z");
const IP = "203.0.113.9";
const ASK = { personId: "pessoa-1", invite: null } as const;

type Usage = { inputTokens?: number; outputTokens?: number; totalTokens?: number; cachedInputTokens?: number };
const USAGE_OK: Usage = { inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: 2300 };

function streamOf(
  chunks: unknown[],
  events?: string[],
): MockLanguageModelV2 {
  return new MockLanguageModelV2({
    doStream: async () => {
      events?.push("model");
      return { stream: simulateReadableStream({ chunks: chunks as never[] }) };
    },
  });
}

const textChunks = (finishReason: "stop" | "length" | "content-filter" = "stop", usage: Usage = USAGE_OK) => [
  { type: "stream-start", warnings: [] },
  { type: "text-start", id: "t1" },
  { type: "text-delta", id: "t1", delta: "Vence quem tiver mais pontos." },
  { type: "text-end", id: "t1" },
  { type: "finish", finishReason, usage, providerMetadata: { anthropic: { cacheCreationInputTokens: 0 } } },
];

interface Setup {
  deps: ChatDeps;
  usage: MemoryUsageStore;
  records: GenerationRecord[];
  events: string[];
  model: MockLanguageModelV2;
  modelFor: ReturnType<typeof vi.fn>;
}

function setup(over: { model?: MockLanguageModelV2; store?: MemoryManualStore; deps?: Partial<ChatDeps>; reserveTimeoutMs?: number } = {}): Setup {
  const events: string[] = [];
  const usage = new MemoryUsageStore();
  const realReserve = usage.reserve.bind(usage);
  usage.reserve = async (c) => {
    events.push("reserve");
    return realReserve(c);
  };
  const store = over.store ?? azulStore(AZUL_MANUAL);
  const model = over.model ?? streamOf(textChunks(), events);
  const modelFor = vi.fn(() => model);
  const records: GenerationRecord[] = [];
  const full = new FullTextRetriever(store);
  const deps: ChatDeps = {
    store,
    retriever: full,
    llm: llmConfig("claude-sonnet-5-5"),
    modelFor,
    now: () => T0,
    free: { usage, retriever: full, ...(over.reserveTimeoutMs ? { reserveTimeoutMs: over.reserveTimeoutMs } : {}) },
    recordGeneration: (r) => void records.push(r),
    ...over.deps,
  };
  return { deps, usage, records, events, model, modelFor };
}

const user = (id: string, parts: unknown[]) => ({ id, role: "user", parts });
function body(extra: Record<string, unknown> = {}) {
  return { gameId: "azul", messages: [user("u1", [{ type: "text", text: "Como vence?" }])], ...extra };
}

/** The route's flow without Next: parse (free key offered, no header) → answer. */
async function ask(s: Setup, b: unknown = body(), opts: { header?: string | null; ip?: string | null; free?: typeof ASK | undefined } = {}) {
  const parsed = parseChatRequest(b, opts.header ?? null, { llm: s.deps.llm, freeApiKey: FREE_KEY });
  if (!parsed.ok) return parsed.response;
  return answerChat(s.deps, parsed.request, opts.ip === undefined ? IP : opts.ip, "free" in opts ? opts.free : ASK);
}

/** Fills a counter of the plan to its limit, so the next reservation is blocked there. */
function exhaust(usage: MemoryUsageStore, reason: string) {
  const plan = planFreeTier({ personId: ASK.personId, ip: IP, invite: null }, new Date(T0), 1);
  if (!plan.ok) throw new Error("plano deveria existir");
  const c = plan.counters.find((x) => x.reason === reason)!;
  usage.used.set(`${c.scope}|${c.subject ?? ""}|${c.period}`, c.limit);
}

const finishMeta = async (res: Response) => (await sseChunks(res)).find((c) => c.type === "finish")?.messageMetadata as Record<string, unknown>;

let errorSpy: ReturnType<typeof vi.spyOn>;
let infoSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

const logged = () => JSON.stringify([...infoSpy.mock.calls, ...errorSpy.mock.calls]);

describe("grátis · ordem: validar → jogo → manual → mensagens → reserva → modelo", () => {
  it("pedido inválido não gasta pergunta", async () => {
    const s = setup();
    const res = await ask(s, { gameId: "azul" });
    expect(res.status).toBe(400);
    expect(s.usage.calls).toEqual([]);
    expect(s.model.doStreamCalls).toHaveLength(0);
  });

  it("jogo inexistente → 404 e nenhuma pergunta gasta", async () => {
    const s = setup();
    const res = await ask(s, body({ gameId: "nao-existe" }));
    expect(res.status).toBe(404);
    expect(s.usage.calls).toEqual([]);
    expect(s.model.doStreamCalls).toHaveLength(0);
  });

  it("manual ilegível → 500 e nenhuma pergunta gasta", async () => {
    const store = new MemoryManualStore({ azul: { "meta.json": JSON.stringify(AZUL), "clean.md": "" } });
    const s = setup({ store });
    const res = await ask(s);
    expect(res.status).toBe(500);
    expect(s.usage.calls).toEqual([]);
  });

  it("reserva primeiro, modelo depois", async () => {
    const s = setup();
    await (await ask(s)).text();
    expect(s.events).toEqual(["reserve", "model"]);
  });
});

describe("grátis · o que é reservado", () => {
  it("contadores do plano (pessoa, IP, grupo, dia e mês do site) com o pior caso da entrada real", async () => {
    const s = setup();
    await (await ask(s)).text();
    const [call] = s.usage.of("reserve");
    if (call?.op !== "reserve") throw new Error("sem reserva");
    const chunks = await new FullTextRetriever(azulStore(AZUL_MANUAL)).getContext("Como vence?", "azul");
    const systemChars = buildSystemPrompt(undefined).length + formatManualBlock(AZUL, chunks).length;
    const worst = freeWorstCase({ systemChars, historyBytes: "Como vence?".length })!;
    const plan = planFreeTier({ personId: ASK.personId, ip: IP, invite: null }, new Date(T0), worst);
    if (!plan.ok) throw new Error("plano");
    const strip = (c: object) => Object.fromEntries(Object.entries(c).filter(([k]) => k !== "reason"));
    expect(call.counters.map(strip)).toEqual(plan.counters.map(strip));
    expect(call.counters.map((c) => c.amount)).toEqual([1, 1, worst, worst, worst]);
  });

  it("a estimativa conta o histórico em bytes UTF-8 (acento e emoji pesam mais)", async () => {
    const a = setup();
    await (await ask(a, body({ messages: [user("u1", [{ type: "text", text: "aaaa" }])] }))).text();
    const b = setup();
    await (await ask(b, body({ messages: [user("u1", [{ type: "text", text: "😀😀" }])] }))).text();
    const amount = (s: Setup) => (s.usage.of("reserve")[0] as { counters: { amount: number }[] }).counters[2]!.amount;
    // 4 ASCII bytes vs 8 emoji bytes: 4 more tokens at US$ 0.125 per million each (rounded up).
    expect(amount(b)).toBeGreaterThanOrEqual(amount(a));
    expect(freeWorstCase({ systemChars: 100, historyBytes: 8 })! - freeWorstCase({ systemChars: 100, historyBytes: 4 })!).toBeLessThanOrEqual(1);
  });

  it("manual enorme (acima de 100 mil tokens) → 422 free_input_too_large, sem reserva e sem modelo", async () => {
    const store = azulStore(`# Azul\n\n## 1. Objetivo (p. 2)\n${"x".repeat(230_000)}\n`);
    const s = setup({ store });
    const res = await ask(s);
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual({ code: "free_input_too_large", error: friendlyErrors("pt-BR").freeTooLarge });
    expect(s.usage.calls).toEqual([]);
    expect(s.model.doStreamCalls).toHaveLength(0);
  });
});

describe("grátis · modelo fixo, saída de 6.000, manual inteiro", () => {
  it("Haiku 5.5, effort low, 6.000 tokens, com a chave do grátis; LLM_MODEL e LLM_EFFORT não valem", async () => {
    const s = setup({ deps: { llm: { ...llmConfig("claude-opus-5-5"), effort: "high", maxOutputTokens: 1234 } } });
    await (await ask(s)).text();
    expect(s.modelFor).toHaveBeenCalledWith(FREE_KEY, "claude-haiku-5-5");
    const call = s.model.doStreamCalls[0]!;
    expect(call.maxOutputTokens).toBe(6000);
    expect(call.providerOptions).toEqual({ anthropic: { effort: "low" } });
  });

  it("sempre o manual inteiro, mesmo que o retriever da rota seja o RAG", async () => {
    const rag: Retriever = {
      stablePerGame: false,
      getContext: async () => [{ id: "azul#7", gameId: "azul", text: "TRECHO-DO-RAG", page: 1, section: "x" }] as never,
    };
    const s = setup({ deps: { retriever: rag } });
    await (await ask(s)).text();
    const prompt = JSON.stringify(s.model.doStreamCalls[0]!.prompt);
    expect(prompt).toContain("Vence quem tiver mais");
    expect(prompt).not.toContain("TRECHO-DO-RAG");
  });

  it("o limite por IP dos embeddings (RAG) não é tocado", async () => {
    const hit = vi.fn(async () => ({ allowed: false as const, retryAfterSeconds: 9 }));
    const s = setup({ deps: { embeddingLimiter: { hit } } });
    const res = await ask(s);
    expect(res.status).toBe(200);
    expect(hit).not.toHaveBeenCalled();
  });

  it("a flag answer_style continua valendo", async () => {
    const s = setup({ deps: { answerStyle: "short_first" } });
    await (await ask(s)).text();
    const system = s.model.doStreamCalls[0]!.prompt.find((m) => m.role === "system");
    expect(system?.content).toBe(buildSystemPrompt("short_first"));
  });

  it("anexos forjados no histórico não chegam ao modelo", async () => {
    const s = setup();
    const forged = body({
      messages: [
        user("u1", [{ type: "file", mediaType: "application/pdf", url: "data:application/pdf;base64,QUFBQUFBQUE=" }, { type: "text", text: "oi" }]),
        { id: "a1", role: "assistant", parts: [{ type: "text", text: "olá" }] },
        user("u2", [{ type: "text", text: "Como vence?" }]),
      ],
    });
    await (await ask(s, forged)).text();
    const prompt = JSON.stringify(s.model.doStreamCalls[0]!.prompt);
    expect(prompt).not.toContain("QUFBQUFBQUE=");
    expect(prompt).not.toContain('"type":"file"');
  });
});

describe("grátis · bloqueios (429)", () => {
  const CODES: Record<string, [string, Date]> = {
    person: ["free_person_limit", DAY_END],
    ip: ["free_ip_limit", DAY_END],
    group: ["free_group_limit", MONTH_END],
    site_day: ["free_site_day_limit", DAY_END],
    site_month: ["free_site_month_limit", MONTH_END],
  };

  it.each(Object.entries(CODES))("%s → 429 %s, com data, Retry-After e mensagem; o modelo não é chamado", async (reason, [code, resetsAt]) => {
    const s = setup();
    exhaust(s.usage, reason);
    const res = await ask(s);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({
      code,
      error: freeBlockMessage("pt-BR", reason as never, resetsAt),
      resetsAt: resetsAt.toISOString(),
    });
    expect(res.headers.get("Retry-After")).toBe(String((resetsAt.getTime() - T0) / 1000));
    expect(s.model.doStreamCalls).toHaveLength(0);
    expect(s.usage.of("settle")).toEqual([]);
    expect(s.usage.of("release")).toEqual([]);
  });

  it("a mensagem vem no idioma do site", async () => {
    const s = setup();
    exhaust(s.usage, "person");
    const res = await ask(s, body({ locale: "en" }));
    expect((await res.json()).error).toBe(freeBlockMessage("en", "person", DAY_END));
  });

  it("cobre todos os motivos do plano com um código estável diferente", () => {
    expect(new Set(Object.values(CODES).map(([c]) => c)).size).toBe(5);
    for (const reason of Object.keys(CODES)) expect(FREE_BLOCK_REASONS).toContain(reason);
  });

  it("IP desconhecido → 429 free_ip_unknown com mensagem própria, sem reserva", async () => {
    const s = setup();
    const res = await ask(s, body(), { ip: null });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ code: "free_ip_unknown", error: freeBlockMessage("pt-BR", "ip_unknown", null) });
    expect(s.usage.calls).toEqual([]);
    expect(s.model.doStreamCalls).toHaveLength(0);
  });

  it("pessoa que chega ao limite depois de 5 perguntas seguidas", async () => {
    const s = setup();
    for (let i = 0; i < 5; i++) {
      const res = await ask(s);
      expect(res.status).toBe(200);
      await res.text();
    }
    const sixth = await ask(s);
    expect(sixth.status).toBe(429);
    expect((await sixth.json()).code).toBe("free_person_limit");
  });
});

describe("grátis · falha fechada (503)", () => {
  it("banco fora do ar → 503 free_unavailable, sem chamar o modelo", async () => {
    const s = setup();
    s.usage.reserveFails = new Error("connect ECONNREFUSED");
    const res = await ask(s);
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ code: "free_unavailable", error: friendlyErrors("pt-BR").freeUnavailable });
    expect(s.model.doStreamCalls).toHaveLength(0);
  });

  it("mensagem no idioma do site", async () => {
    const s = setup();
    s.usage.reserveFails = new Error("x");
    const res = await ask(s, body({ locale: "en" }));
    expect((await res.json()).error).toBe(friendlyErrors("en").freeUnavailable);
  });

  it("reserva que não responde → 503 depois do tempo limite, sem chamar o modelo", async () => {
    const s = setup({ reserveTimeoutMs: 30 });
    s.usage.reserveFails = "hang";
    const t = Date.now();
    const res = await ask(s);
    expect(Date.now() - t).toBeGreaterThanOrEqual(25);
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("free_unavailable");
    expect(s.model.doStreamCalls).toHaveLength(0);
  });

  it("o tempo limite padrão é de 5 segundos", () => {
    expect(FREE_RESERVE_TIMEOUT_MS).toBe(5000);
  });

  it("o erro do banco vai para o log limpo, sem a chave do grátis", async () => {
    const s = setup();
    s.usage.reserveFails = new Error(`falhou com ${FREE_KEY}`);
    await ask(s);
    expect(errorSpy).toHaveBeenCalled();
    expect(logged()).not.toContain(FREE_KEY);
    expect(logged()).toContain("[chave]");
  });

  it("pedido do grátis sem a ligação do grátis (bug de montagem) → 503, nunca chama o modelo", async () => {
    const noDeps = setup();
    delete noDeps.deps.free;
    expect((await ask(noDeps)).status).toBe(503);
    expect(noDeps.model.doStreamCalls).toHaveLength(0);
    const noAsk = setup();
    expect((await ask(noAsk, body(), { free: undefined })).status).toBe(503);
    expect(noAsk.model.doStreamCalls).toHaveLength(0);
  });
});

describe("grátis · fim da reserva", () => {
  it("resposta normal → settle com o custo real; o contador deixa de ser o pior caso", async () => {
    const s = setup();
    await (await ask(s)).text();
    const [reserve] = s.usage.of("reserve");
    if (reserve?.op !== "reserve") throw new Error();
    expect(s.usage.of("settle")).toEqual([{ op: "settle", reservationId: "res-1", actualMicros: 30 }]);
    expect(s.usage.of("release")).toEqual([]);
    const money = reserve.counters.filter((c) => c.money);
    expect(money).toHaveLength(3);
    for (const c of money) expect(s.usage.usedOf(c)).toBe(30);
    // The question itself is still counted.
    expect(s.usage.usedOf(reserve.counters[0]!)).toBe(1);
  });

  it("a resposta só termina depois do settle (a função da Vercel não encerra antes)", async () => {
    const s = setup();
    s.usage.settleDelayMs = 120;
    await (await ask(s)).text();
    expect(s.usage.settled).toEqual(["res-1"]);
  });

  it("recusa do modelo → settle com o custo real dos tokens gastos", async () => {
    const s = setup({ model: streamOf(textChunks("content-filter", { inputTokens: 30, outputTokens: 2, totalTokens: 32 })) });
    await (await ask(s)).text();
    expect(s.usage.of("settle")).toEqual([{ op: "settle", reservationId: "res-1", actualMicros: 4 }]);
    expect(s.usage.of("release")).toEqual([]);
  });

  it("resposta cortada pelo limite de saída → settle com o custo real", async () => {
    const s = setup({ model: streamOf(textChunks("length", { inputTokens: 30, outputTokens: 8, totalTokens: 38 })) });
    await (await ask(s)).text();
    expect(s.usage.of("settle")).toEqual([{ op: "settle", reservationId: "res-1", actualMicros: 7 }]);
  });

  it("custo desconhecido (o provedor não informou os tokens) → a reserva fica como está", async () => {
    const s = setup({ model: streamOf(textChunks("stop", {})) });
    await (await ask(s)).text();
    await flush();
    expect(s.usage.of("settle")).toEqual([]);
    expect(s.usage.of("release")).toEqual([]);
  });

  it("falha no settle → a resposta chega inteira e o erro vai para o log limpo", async () => {
    const s = setup();
    s.usage.settleFails = new Error(`conexão caiu, chave ${FREE_KEY}`);
    const res = await ask(s);
    const chunks = await sseChunks(res);
    expect(chunks.some((c) => c.type === "text-delta")).toBe(true);
    expect(chunks.some((c) => c.type === "error")).toBe(false);
    expect(chunks.at(-1)).toBeDefined();
    expect(logged()).not.toContain(FREE_KEY);
    expect(logged()).toContain("[chave]");
  });

  it("erro do provedor ANTES de qualquer conteúdo → release (a pergunta volta), sem settle", async () => {
    const error = new APICallError({
      message: `invalid x-api-key ${FREE_KEY}`,
      url: "https://api.anthropic.com/v1/messages",
      requestBodyValues: { key: FREE_KEY },
      statusCode: 401,
      responseBody: `{"error":"bad ${FREE_KEY}"}`,
      isRetryable: false,
    });
    const s = setup({ model: new MockLanguageModelV2({ doStream: async () => { throw error; } }) });
    const res = await ask(s);
    const text = await res.text();
    const [reserve] = s.usage.of("reserve");
    if (reserve?.op !== "reserve") throw new Error();
    expect(s.usage.of("release")).toEqual([{ op: "release", reservationId: "res-1" }]);
    expect(s.usage.of("settle")).toEqual([]);
    for (const c of reserve.counters) expect(s.usage.usedOf(c)).toBe(0);
    // The chat shows "free test unavailable", never the cause, never the key.
    expect(text).toContain(friendlyErrors("pt-BR").freeUnavailable);
    expect(text).not.toContain(FREE_KEY);
    expect(logged()).not.toContain(FREE_KEY);
  });

  it("falha no release → só o log limpo; a resposta de erro chega normalmente", async () => {
    const s = setup({ model: new MockLanguageModelV2({ doStream: async () => { throw new APICallError({ message: `x ${FREE_KEY}`, url: "u", requestBodyValues: {}, statusCode: 402, responseBody: "{}" }); } }) });
    s.usage.releaseFails = new Error(`rede ${FREE_KEY}`);
    const text = await (await ask(s)).text();
    expect(text).toContain(friendlyErrors("pt-BR").freeUnavailable);
    expect(logged()).not.toContain(FREE_KEY);
  });

  it("sobrecarga antes do conteúdo → release e a mensagem de sobrecarga de sempre", async () => {
    const s = setup({ model: new MockLanguageModelV2({ doStream: async () => { throw new APICallError({ message: "overloaded", url: "u", requestBodyValues: {}, statusCode: 529, responseBody: "{}", isRetryable: false }); } }) });
    const text = await (await ask(s)).text();
    expect(text).toContain(friendlyErrors("pt-BR").overloaded);
    expect(s.usage.of("release")).toHaveLength(1);
  });

  it("falha do nosso lado depois da reserva (antes de enviar algo) → release e 500", async () => {
    const s = setup();
    s.modelFor.mockImplementation(() => {
      throw new Error(`provedor não montou ${FREE_KEY}`);
    });
    const res = await ask(s);
    expect(res.status).toBe(500);
    expect((await res.json()).code).toBe("internal_error");
    expect(s.usage.of("release")).toEqual([{ op: "release", reservationId: "res-1" }]);
    expect(logged()).not.toContain(FREE_KEY);
  });

  it("erro no MEIO da resposta → a reserva fica (sem release, sem settle)", async () => {
    const mid = streamOf([
      { type: "stream-start", warnings: [] },
      { type: "text-start", id: "t1" },
      { type: "text-delta", id: "t1", delta: "Vence quem" },
      { type: "error", error: { type: "overloaded_error" } },
    ]);
    const s = setup({ model: mid });
    const text = await (await ask(s)).text();
    await flush();
    expect(text).toContain("Vence quem");
    expect(s.usage.of("release")).toEqual([]);
    expect(s.usage.of("settle")).toEqual([]);
    const [reserve] = s.usage.of("reserve");
    if (reserve?.op !== "reserve") throw new Error();
    expect(s.usage.usedOf(reserve.counters[0]!)).toBe(1);
    expect(s.usage.usedOf(reserve.counters[4]!)).toBe(reserve.counters[4]!.amount);
  });

  it("pessoa que fecha a página no meio → a reserva fica", async () => {
    const slow = new MockLanguageModelV2({
      doStream: async () => ({
        stream: simulateReadableStream({ chunks: textChunks() as never[], initialDelayInMs: 0, chunkDelayInMs: 40 }),
      }),
    });
    const s = setup({ model: slow });
    const res = await ask(s);
    const reader = res.body!.getReader();
    await reader.read();
    await reader.cancel();
    await new Promise((r) => setTimeout(r, 400));
    expect(s.usage.of("release")).toEqual([]);
    expect(s.usage.of("settle")).toEqual([]);
    const [reserve] = s.usage.of("reserve");
    if (reserve?.op !== "reserve") throw new Error();
    expect(s.usage.usedOf(reserve.counters[0]!)).toBe(1);
  });
});

describe("grátis · metadata e medição", () => {
  it("o fim da resposta leva as perguntas que restam, junto com o que já existia", async () => {
    const s = setup();
    const meta = await finishMeta(await ask(s));
    expect(meta).toMatchObject({ model: "claude-haiku-5-5", provider: "anthropic", retrievalMode: "full_context", free: { questionsLeft: 4 } });
  });

  it("a segunda pergunta mostra 3 restantes", async () => {
    const s = setup();
    await (await ask(s)).text();
    s.modelFor.mockReturnValue(streamOf(textChunks()));
    expect((await finishMeta(await ask(s))).free).toEqual({ questionsLeft: 3 });
  });

  it("o trace marca a resposta como do grátis, sem pessoa, IP nem cookie", async () => {
    const s = setup();
    await (await ask(s)).text();
    await flush();
    expect(s.records).toHaveLength(1);
    expect(s.records[0]).toMatchObject({ free: true, model: "claude-haiku-5-5", error: null });
    const dump = JSON.stringify(s.records);
    for (const secret of [ASK.personId, IP, FREE_KEY]) expect(dump).not.toContain(secret);
  });

  it("o trace leva o grupo, as perguntas que restam e quanto do mês o site já gastou antes desta (G5)", async () => {
    const s = setup();
    const plan = planFreeTier({ personId: ASK.personId, ip: IP, invite: null }, new Date(T0), 1);
    if (!plan.ok) throw new Error("plano deveria existir");
    const month = plan.counters.find((c) => c.reason === "site_month")!;
    s.usage.used.set(`${month.scope}|${month.subject ?? ""}|${month.period}`, 2_500_000);
    await (await ask(s)).text();
    await flush();
    expect(s.records[0]!.freeUse).toEqual({ group: "open", questionsLeft: 4, monthPercent: 50 });
  });

  it("com convite, o grupo é só \"invite\": nunca o id nem o nome", async () => {
    const s = setup();
    const invite = { id: "convite-secreto-1", enabled: true, expiresAt: new Date(T0 + 86_400_000) };
    const parsed = parseChatRequest(body(), null, { llm: s.deps.llm, freeApiKey: FREE_KEY });
    if (!parsed.ok) throw new Error("pedido deveria valer");
    await (await answerChat(s.deps, parsed.request, IP, { personId: ASK.personId, invite })).text();
    await flush();
    expect(s.records[0]!.freeUse).toEqual({ group: "invite", questionsLeft: 14, monthPercent: 0 });
    expect(JSON.stringify(s.records)).not.toContain(invite.id);
  });

  it("o trace do erro antes do conteúdo também é marcado, com o tipo real do erro", async () => {
    const s = setup({ model: new MockLanguageModelV2({ doStream: async () => { throw new APICallError({ message: "m", url: "u", requestBodyValues: {}, statusCode: 402, responseBody: "{}" }); } }) });
    await (await ask(s)).text();
    await flush();
    expect(s.records[0]).toMatchObject({ free: true, error: { kind: "noCredit", httpStatus: 402 } });
  });

  it("a chave do grátis nunca aparece na resposta, no log nem no trace", async () => {
    const s = setup();
    const text = await (await ask(s)).text();
    await flush();
    expect(text).not.toContain(FREE_KEY);
    expect(logged()).not.toContain(FREE_KEY);
    expect(JSON.stringify(s.records)).not.toContain(FREE_KEY);
  });
});

describe("chave própria · nada muda e os contadores não são tocados", () => {
  it("com chave no header: modelo e chave dela, sem reserva, sem settle, metadata como sempre", async () => {
    const s = setup();
    const res = await ask(s, body({ model: "claude-opus-5-5" }), { header: USER_KEY });
    const meta = await finishMeta(res);
    expect(s.modelFor).toHaveBeenCalledWith(USER_KEY, "claude-opus-5-5");
    expect(s.usage.calls).toEqual([]);
    expect(meta).not.toHaveProperty("free");
    await flush();
    expect(s.records[0]).not.toHaveProperty("free");
    expect(s.records[0]).not.toHaveProperty("freeUse");
    // The model and the limits are the person's: the server's 1234 output cap and no 6000 override.
    expect(s.model.doStreamCalls[0]!.maxOutputTokens).toBe(1234);
  });

  it("nem o bloqueio do grátis atinge quem usa a própria chave", async () => {
    const s = setup();
    exhaust(s.usage, "site_month");
    exhaust(s.usage, "person");
    const res = await ask(s, body(), { header: USER_KEY });
    expect(res.status).toBe(200);
    expect(s.usage.calls).toEqual([]);
  });
});
