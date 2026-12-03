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

const SERVER_KEY = "sk-ant-servidor-0000";
const USER_KEY = "sk-ant-usuario-1111";

type TestDeps = ChatDeps & { model: MockLanguageModelV2; keysUsed: string[]; modelsUsed: string[] };

/**
 * Por padrão simula o modo local (chave do servidor ligada), para os testes que não
 * são sobre a chave. `serverApiKey: undefined` simula o deploy (chave do servidor desligada).
 */
function deps(
  over: Partial<Omit<ChatDeps, "modelFor">> & { model?: MockLanguageModelV2 } = {},
): TestDeps {
  const s = over.store ?? store();
  const model = over.model ?? okModel();
  const keysUsed: string[] = [];
  const modelsUsed: string[] = [];
  return {
    store: s,
    retriever: over.retriever ?? new FullTextRetriever(s),
    llm: over.llm ?? LLM,
    serverApiKey: "serverApiKey" in over ? over.serverApiKey : SERVER_KEY,
    model,
    keysUsed,
    modelsUsed,
    modelFor: (apiKey, modelId) => {
      keysUsed.push(apiKey);
      modelsUsed.push(modelId);
      return model;
    },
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

// ---------- chave da Anthropic (F10 · traga sua chave) ----------

describe("handleChat · chave da Anthropic", () => {
  it("sem chave no header e sem chave do servidor → 401 missing_key, modelo nunca criado", async () => {
    const d = deps({ serverApiKey: undefined });
    const res = await handleChat(d, body(), null);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "missing_key", error: FRIENDLY_ERRORS.missingKey });
    await flush();
    expect(d.keysUsed).toEqual([]);
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it.each([
    ["vazio", ""],
    ["só espaços", "   "],
  ])("header %s sem chave do servidor → 401 missing_key", async (_n, header) => {
    const d = deps({ serverApiKey: undefined });
    const res = await handleChat(d, body(), header);
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ code: "missing_key" });
    expect(d.keysUsed).toEqual([]);
  });

  it("a chave é conferida antes do corpo: sem chave, até corpo inválido dá 401", async () => {
    const d = deps({ serverApiKey: undefined });
    const res = await handleChat(d, null, null);
    expect(res.status).toBe(401);
  });

  it("com chave no header → o modelo é criado com ela (sem espaços nas pontas)", async () => {
    const d = deps({ serverApiKey: undefined });
    const res = await handleChat(d, body(), `  ${USER_KEY}  `);
    expect(res.status).toBe(200);
    await res.text();
    expect(d.keysUsed).toEqual([USER_KEY]);
    expect(d.model.doStreamCalls).toHaveLength(1);
  });

  it("a chave do header tem prioridade sobre a do servidor", async () => {
    const d = deps();
    await (await handleChat(d, body(), USER_KEY)).text();
    expect(d.keysUsed).toEqual([USER_KEY]);
  });

  it("modo local: sem header, usa a chave do servidor", async () => {
    const d = deps();
    await (await handleChat(d, body(), null)).text();
    expect(d.keysUsed).toEqual([SERVER_KEY]);
  });

  it("cada requisição cria o modelo com a própria chave", async () => {
    const d = deps({ serverApiKey: undefined });
    await (await handleChat(d, body(), "sk-ant-a")).text();
    await (await handleChat(d, body(), "sk-ant-b")).text();
    expect(d.keysUsed).toEqual(["sk-ant-a", "sk-ant-b"]);
  });

  it.each([
    ["espaço no meio", "sk-ant abc"],
    ["quebra de linha", "sk-ant-abc\nX-Outro: 1"],
    ["caractere fora do ASCII", "sk-ant-ção"],
    ["longa demais (257)", "k".repeat(257)],
  ])("header malformado (%s) → 401 invalid_key, sem cair na chave do servidor", async (_n, header) => {
    const d = deps(); // chave do servidor ligada: mesmo assim não pode ser usada
    const res = await handleChat(d, body(), header);
    expect(res.status).toBe(401);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ code: "invalid_key", error: FRIENDLY_ERRORS.invalidKey });
    expect(text).not.toContain(header.trim());
    await flush();
    expect(d.keysUsed).toEqual([]);
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("chave de 256 caracteres ainda é aceita", async () => {
    const d = deps({ serverApiKey: undefined });
    const key = "k".repeat(256);
    await (await handleChat(d, body(), key)).text();
    expect(d.keysUsed).toEqual([key]);
  });
});

// ---------- modelo escolhido pela pessoa (F10) ----------
// Com a própria chave, a pessoa paga: escolhe qualquer modelo Claude. Com a chave do
// servidor (modo local), só o modelo padrão, para ninguém gastar a conta do dono com outro.

describe("handleChat · modelo escolhido", () => {
  const withModel = (model: unknown) => ({ ...body(), model });

  it("sem `model` no corpo → o modelo padrão do servidor", async () => {
    const d = deps({ serverApiKey: undefined });
    await (await handleChat(d, body(), USER_KEY)).text();
    expect(d.modelsUsed).toEqual(["mock"]);
  });

  it.each(["claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5", "claude-opus-4-1-20250805", "claude-3.7-x"])(
    "com a própria chave, qualquer modelo Claude (%s) é usado",
    async (model) => {
      const d = deps({ serverApiKey: undefined });
      const res = await handleChat(d, withModel(model), USER_KEY);
      expect(res.status).toBe(200);
      await res.text();
      expect(d.modelsUsed).toEqual([model]);
      expect(d.keysUsed).toEqual([USER_KEY]);
    },
  );

  it("espaços nas pontas do nome são ignorados", async () => {
    const d = deps({ serverApiKey: undefined });
    await (await handleChat(d, withModel("  claude-opus-5-5 "), USER_KEY)).text();
    expect(d.modelsUsed).toEqual(["claude-opus-5-5"]);
  });

  it.each([
    ["outro provedor", "gpt-4o"],
    ["maiúsculas", "Claude-Opus-5-5"],
    ["maiúscula logo depois do prefixo", "claude-Opus-5-5"],
    ["algo antes do prefixo", "anthropic.claude-opus-5-5"],
    ["espaço no meio", "claude opus"],
    ["só o prefixo", "claude-"],
    ["vazio", ""],
    ["caractere estranho", "claude-opus/../x"],
    ["longo demais", `claude-${"a".repeat(70)}`],
    ["não é texto", 42],
  ])("nome fora do formato Claude (%s) → 400 invalid_model, modelo nunca criado", async (_n, model) => {
    const d = deps({ serverApiKey: undefined });
    const res = await handleChat(d, withModel(model), USER_KEY);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "invalid_model", error: FRIENDLY_ERRORS.invalidModel });
    await flush();
    expect(d.modelsUsed).toEqual([]);
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("chave do servidor + outro modelo → 400 model_needs_own_key, modelo nunca criado", async () => {
    const d = deps(); // modo local, sem header
    const res = await handleChat(d, withModel("claude-opus-5-5"), null);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "model_needs_own_key", error: FRIENDLY_ERRORS.modelNeedsOwnKey });
    await flush();
    expect(d.keysUsed).toEqual([]);
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("chave do servidor + o próprio modelo padrão → aceito", async () => {
    const d = deps({ llm: { ...LLM, model: "claude-haiku-5-5" } });
    const res = await handleChat(d, withModel("claude-haiku-5-5"), null);
    expect(res.status).toBe(200);
    await res.text();
    expect(d.modelsUsed).toEqual(["claude-haiku-5-5"]);
    expect(d.keysUsed).toEqual([SERVER_KEY]);
  });

  it("com a própria chave, mesmo com a do servidor ligada, pode trocar o modelo", async () => {
    const d = deps();
    await (await handleChat(d, withModel("claude-opus-5-5"), USER_KEY)).text();
    expect(d.modelsUsed).toEqual(["claude-opus-5-5"]);
    expect(d.keysUsed).toEqual([USER_KEY]);
  });

  it("o log de uso mostra o modelo usado de fato", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    try {
      const d = deps({ serverApiKey: undefined });
      await (await handleChat(d, withModel("claude-opus-5-5"), USER_KEY)).text();
      await flush();
      expect(info).toHaveBeenCalledWith("[api/chat] uso", expect.objectContaining({ model: "claude-opus-5-5" }));
    } finally {
      info.mockRestore();
    }
  });
});

describe("handleChat · a chave nunca vaza", () => {
  let infoSpy: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
  });

  /** Erro do provedor que repete a chave (ex.: "invalid x-api-key: sk-ant-…"). */
  const keyError = (key: string) =>
    new APICallError({
      message: `invalid x-api-key: ${key}`,
      url: "https://api.example/v1/messages",
      requestBodyValues: { apiKey: key },
      statusCode: 400,
      responseBody: `{"error":"bad key ${key}"}`,
      isRetryable: false,
    });

  it("erro do provedor com a chave na mensagem: nem a resposta nem o console.error têm a chave", async () => {
    const d = deps({ model: failingModel(keyError(USER_KEY)) });
    const res = await handleChat(d, body(), USER_KEY);
    const raw = await res.text();
    await flush();
    expect(raw).not.toContain(USER_KEY);
    expect(errorSpy).toHaveBeenCalled(); // o erro é logado…
    const logged = errorSpy.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(logged).toContain("invalid x-api-key"); // …com a mensagem útil…
    expect(logged).not.toContain(USER_KEY); // …mas sem a chave
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(USER_KEY);
  });

  it("o mesmo vale para a chave do servidor", async () => {
    const d = deps({ model: failingModel(keyError(SERVER_KEY)) });
    await (await handleChat(d, body(), null)).text();
    await flush();
    const logged = errorSpy.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(logged).not.toContain(SERVER_KEY);
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(SERVER_KEY);
  });

  it("o log de uso não tem a chave", async () => {
    const d = deps({ model: cachingModel(1, 1) });
    await (await handleChat(d, body(), USER_KEY)).text();
    await flush();
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(infoSpy.mock.calls)).not.toContain(USER_KEY);
  });

  it("erro inesperado com a chave na mensagem: o console.error não tem a chave", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new Error(`falhou com ${USER_KEY}`);
      },
    };
    const d = deps({ retriever });
    const res = await handleChat(d, body(), USER_KEY);
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain(USER_KEY);
    const logged = errorSpy.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(logged).toContain("falhou com");
    expect(JSON.stringify(errorSpy.mock.calls)).not.toContain(USER_KEY);
    expect(logged).not.toContain(USER_KEY);
  });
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
