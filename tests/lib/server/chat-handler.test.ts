import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { formatManualBlock } from "@/lib/core/context";
import { SYSTEM_PROMPT } from "@/lib/core/prompt";
import { ManualInvalidError } from "@/lib/core/errors";
import type { Retriever } from "@/lib/core/retriever";
import type { Config, ContextChunk, GameId, GameMeta } from "@/lib/core/types";
import { FRIENDLY_ERRORS } from "@/lib/llm/errors";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// ---------- fixtures ----------

const AZUL: GameMeta = { id: "azul", name: "Azul", manualVersion: "2ª ed.", language: "pt-BR" };
const AZUL_MANUAL = "# Azul\n\n## 1. Objetivo (p. 2)\nVence quem tiver mais [PV].\n";
const AZUL_CHUNK: ContextChunk = {
  id: "azul#full",
  gameId: "azul",
  text: AZUL_MANUAL,
  source: "Manual completo",
};
const LLM: Config["llm"] = { provider: "anthropic", model: "mock", maxOutputTokens: 1234 };
const CACHE = { anthropic: { cacheControl: { type: "ephemeral" } } };

function store() {
  return new MemoryManualStore({
    azul: { "meta.json": JSON.stringify(AZUL), "clean.md": AZUL_MANUAL },
  });
}

function okModel(text = "Resposta do bot (Fonte: 1. Objetivo, p. 2)") {
  return new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: text },
          { type: "text-end", id: "t1" },
          {
            type: "finish",
            finishReason: "stop",
            usage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 },
          },
        ],
      }),
    }),
  });
}

/** Modelo que reporta uso com cache, como a Anthropic faz no chunk "finish". */
function cachingModel(cacheRead: number, cacheWrite: number) {
  return new MockLanguageModelV2({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "stream-start", warnings: [] },
          { type: "text-start", id: "t1" },
          { type: "text-delta", id: "t1", delta: "ok" },
          { type: "text-end", id: "t1" },
          {
            type: "finish",
            finishReason: "stop",
            usage: { inputTokens: 30, outputTokens: 8, totalTokens: 38, cachedInputTokens: cacheRead },
            providerMetadata: { anthropic: { cacheCreationInputTokens: cacheWrite } },
          },
        ],
      }),
    }),
  });
}

function failingModel(error: unknown) {
  return new MockLanguageModelV2({
    doStream: async () => {
      throw error;
    },
  });
}

function deps(over: Partial<ChatDeps> = {}): ChatDeps & { model: MockLanguageModelV2 } {
  const s = over.store ?? store();
  return {
    store: s,
    retriever: over.retriever ?? new FullTextRetriever(s),
    model: (over.model as MockLanguageModelV2 | undefined) ?? okModel(),
    llm: over.llm ?? LLM,
  };
}

function user(id: string, text: string) {
  return { id, role: "user", parts: [{ type: "text", text }] };
}
function assistant(id: string, text: string) {
  return { id, role: "assistant", parts: [{ type: "text", text }] };
}
function body(messages: unknown[] = [user("u1", "Como vence?")], gameId = "azul") {
  return { gameId, messages };
}

/** Lê o stream SSE do useChat e devolve os objetos de cada `data:`. */
async function sseChunks(res: Response): Promise<Array<Record<string, unknown>>> {
  const text = await res.text();
  return text
    .split("\n")
    .filter((l) => l.startsWith("data: ") && l !== "data: [DONE]")
    .map((l) => JSON.parse(l.slice("data: ".length)) as Record<string, unknown>);
}

/** O streamText chama o modelo de forma assíncrona: espera tarefas pendentes antes de checar. */
async function flush() {
  await new Promise((r) => setTimeout(r, 20));
}

class RecordingRetriever implements Retriever {
  questions: string[] = [];
  constructor(private readonly inner: Retriever) {}
  async getContext(question: string, gameId: GameId) {
    this.questions.push(question);
    return this.inner.getContext(question, gameId);
  }
}

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errorSpy.mockRestore();
});

// ---------- 400 ----------

describe("handleChat · 400 (input inválido)", () => {
  const invalid: Array<[string, unknown]> = [
    ["body nulo (JSON inválido)", null],
    ["sem gameId", { messages: [user("u1", "oi")] }],
    ["gameId com path traversal", body(undefined, "../segredo")],
    ["gameId com maiúscula", body(undefined, "Azul")],
    ["messages vazio", body([])],
    ["role system vinda do cliente", body([{ id: "s", role: "system", parts: [] }])],
    ["mensagem sem parts", body([{ id: "u1", role: "user" }])],
  ];

  it.each(invalid)("%s → 400 sem chamar o modelo", async (_name, input) => {
    const d = deps();
    const res = await handleChat(d, input);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "Requisição inválida" });
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });
});

// ---------- 404 / 500 ----------

describe("handleChat · erros de jogo/manual", () => {
  it("jogo inexistente → 404 sem chamar retriever nem modelo", async () => {
    const s = store();
    const retriever = new RecordingRetriever(new FullTextRetriever(s));
    const d = deps({ store: s, retriever });
    const res = await handleChat(d, body(undefined, "fantasma"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Jogo não encontrado: fantasma" });
    expect(retriever.questions).toEqual([]);
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("manual inválido → 500 'Manual indisponível' sem chamar o modelo", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new ManualInvalidError("azul", "clean.md vazio");
      },
    };
    const d = deps({ retriever });
    const res = await handleChat(d, body());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "Manual indisponível" });
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("erro inesperado → 500 'Erro interno' sem vazar a mensagem, e é logado", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new Error("segredo-interno");
      },
    };
    const d = deps({ retriever });
    const res = await handleChat(d, body());
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "Erro interno" });
    expect(text).not.toContain("segredo-interno");
    expect(errorSpy).toHaveBeenCalled();
  });
});

// ---------- caminho feliz ----------

describe("handleChat · mensagens enviadas ao modelo", () => {
  it("responde 200 em stream com o texto do modelo", async () => {
    const d = deps({ model: okModel("Vence quem tiver mais [PV].") });
    const res = await handleChat(d, body());
    expect(res.status).toBe(200);
    const deltas = (await sseChunks(res))
      .filter((c) => c.type === "text-delta")
      .map((c) => c.delta)
      .join("");
    expect(deltas).toBe("Vence quem tiver mais [PV].");
  });

  it("ordem: system prompt → manual (cacheado) → histórico na ordem recebida", async () => {
    const d = deps();
    const res = await handleChat(
      d,
      body([user("u1", "Primeira?"), assistant("a1", "Resposta 1"), user("u2", "Segunda?")]),
    );
    await res.text();
    expect(d.model.doStreamCalls).toHaveLength(1);
    const prompt = d.model.doStreamCalls[0]!.prompt;

    expect(prompt).toHaveLength(5);
    expect(prompt[0]).toEqual({ role: "system", content: SYSTEM_PROMPT });
    expect(prompt[1]).toEqual({
      role: "system",
      content: formatManualBlock(AZUL, [AZUL_CHUNK]),
      providerOptions: CACHE,
    });
    expect(prompt.slice(2)).toMatchObject([
      { role: "user", content: [{ type: "text", text: "Primeira?" }] },
      { role: "assistant", content: [{ type: "text", text: "Resposta 1" }] },
      { role: "user", content: [{ type: "text", text: "Segunda?" }] },
    ]);
  });

  it("o breakpoint de cache fica só no bloco do manual", async () => {
    const d = deps();
    await (await handleChat(d, body([user("u1", "a"), assistant("a1", "b"), user("u2", "c")]))).text();
    const prompt = d.model.doStreamCalls[0]!.prompt;
    const cached = prompt.filter((m) => m.providerOptions !== undefined);
    expect(cached).toEqual([prompt[1]]);
  });

  it("prefixo (system + manual) é idêntico entre perguntas diferentes (cache)", async () => {
    const d = deps();
    await (await handleChat(d, body([user("u1", "Pergunta A")]))).text();
    await (
      await handleChat(d, body([user("u1", "Pergunta A"), assistant("a1", "R"), user("u2", "Outra B")]))
    ).text();
    const [a, b] = d.model.doStreamCalls;
    expect(b!.prompt.slice(0, 2)).toEqual(a!.prompt.slice(0, 2));
  });

  it("sem cacheControl quando o provedor não é anthropic", async () => {
    const d = deps({ llm: { ...LLM, provider: "openai" } });
    await (await handleChat(d, body())).text();
    const prompt = d.model.doStreamCalls[0]!.prompt;
    expect(prompt[1]).toEqual({ role: "system", content: formatManualBlock(AZUL, [AZUL_CHUNK]) });
    expect(prompt.every((m) => m.providerOptions === undefined)).toBe(true);
  });

  it("passa a última pergunta do usuário para o retriever", async () => {
    const s = store();
    const retriever = new RecordingRetriever(new FullTextRetriever(s));
    const d = deps({ store: s, retriever });
    await (
      await handleChat(
        d,
        body([
          user("u1", "Primeira?"),
          assistant("a1", "R1"),
          { id: "u2", role: "user", parts: [{ type: "text", text: "Seg" }, { type: "text", text: "unda?" }] },
        ]),
      )
    ).text();
    expect(retriever.questions).toEqual(["Segunda?"]);
  });

  it("usa maxOutputTokens da config", async () => {
    const d = deps();
    await (await handleChat(d, body())).text();
    expect(d.model.doStreamCalls[0]!.maxOutputTokens).toBe(1234);
  });
});

// ---------- effort (F9) ----------

describe("handleChat · effort da config", () => {
  it.each(["low", "medium", "high", "xhigh", "max"] as const)(
    "anthropic com effort %s → providerOptions.anthropic.effort",
    async (effort) => {
      const d = deps({ llm: { ...LLM, effort } });
      await (await handleChat(d, body())).text();
      expect(d.model.doStreamCalls[0]!.providerOptions).toEqual({ anthropic: { effort } });
    },
  );

  it("sem effort na config → não envia effort (vale o padrão do modelo)", async () => {
    const d = deps();
    await (await handleChat(d, body())).text();
    expect(d.model.doStreamCalls[0]!.providerOptions?.anthropic?.effort).toBeUndefined();
  });

  it("provedor openai ignora o effort", async () => {
    const d = deps({ llm: { ...LLM, provider: "openai", effort: "low" } });
    await (await handleChat(d, body())).text();
    expect(d.model.doStreamCalls[0]!.providerOptions?.anthropic).toBeUndefined();
  });
});

// ---------- observabilidade do cache ----------

describe("handleChat · log de uso e cache", () => {
  let infoSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
  });

  it("loga jogo, modelo, tokens e leitura/escrita de cache ao terminar", async () => {
    const d = deps({ model: cachingModel(2300, 0) });
    await (await handleChat(d, body())).text();
    await flush();
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).toHaveBeenCalledWith("[api/chat] uso", {
      gameId: "azul",
      model: "mock",
      inputTokens: 30,
      outputTokens: 8,
      cacheReadTokens: 2300,
      cacheWriteTokens: 0,
    });
  });

  it("1ª pergunta: registra a escrita no cache", async () => {
    const d = deps({ model: cachingModel(0, 2300) });
    await (await handleChat(d, body())).text();
    await flush();
    expect(infoSpy).toHaveBeenCalledWith(
      "[api/chat] uso",
      expect.objectContaining({ cacheReadTokens: 0, cacheWriteTokens: 2300 }),
    );
  });

  it("não loga o conteúdo da conversa nem do manual", async () => {
    const d = deps({ model: cachingModel(1, 1) });
    await (await handleChat(d, body([user("u1", "PERGUNTA-SECRETA-123")]))).text();
    await flush();
    expect(infoSpy).toHaveBeenCalledTimes(1); // houve log, e ele não tem conteúdo
    const logged = JSON.stringify(infoSpy.mock.calls);
    expect(logged).not.toContain("PERGUNTA-SECRETA-123");
    expect(logged).not.toContain("Vence quem tiver");
  });

  it("loga uma vez por resposta do modelo, nunca nas requisições que falham antes dele", async () => {
    const d = deps({ model: cachingModel(5, 0) });
    await handleChat(d, body(undefined, "fantasma")); // 404
    await handleChat(d, null); // 400
    await (await handleChat(d, body())).text(); // ok
    await flush();
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).toHaveBeenCalledWith("[api/chat] uso", expect.objectContaining({ gameId: "azul" }));
  });
});

// ---------- erros do provedor ----------

describe("handleChat · erros do provedor viram mensagem amigável no stream", () => {
  const SECRET = "corpo-cru-do-provedor";
  const apiError = (statusCode: number) =>
    new APICallError({
      message: SECRET,
      url: "https://api.example/v1/messages",
      requestBodyValues: {},
      statusCode,
      responseBody: SECRET,
      isRetryable: false, // sem retry: o teste não espera o backoff do SDK
    });

  const cases: Array<[string, unknown, string]> = [
    ["429", apiError(429), FRIENDLY_ERRORS.rateLimited],
    ["529", apiError(529), FRIENDLY_ERRORS.overloaded],
    ["erro desconhecido", new Error(SECRET), FRIENDLY_ERRORS.generic],
  ];

  it.each(cases)("%s → errorText amigável, sem vazar detalhes", async (_n, error, expected) => {
    const d = deps({ model: failingModel(error) });
    const res = await handleChat(d, body());
    const raw = await res.clone().text();
    const errors = (await sseChunks(res)).filter((c) => c.type === "error");
    expect(errors).toEqual([{ type: "error", errorText: expected }]);
    expect(raw).not.toContain(SECRET);
  });
});
