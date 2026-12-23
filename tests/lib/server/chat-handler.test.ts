import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { handleChat, type ChatDeps } from "@/lib/server/chat-handler";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { PARTIAL_MANUAL_NOTE, formatManualBlock } from "@/lib/core/context";
import { SYSTEM_PROMPT } from "@/lib/core/prompt";
import { ManualInvalidError } from "@/lib/core/errors";
import type { Retriever } from "@/lib/core/retriever";
import type { ContextChunk } from "@/lib/core/types";
import { FRIENDLY_ERRORS } from "@/lib/llm/friendly-errors";
import { friendlyErrors } from "@/lib/llm/friendly-errors";
import {
  AZUL,
  AZUL_MANUAL,
  RecordingRetriever,
  SERVER_KEY,
  USER_KEY,
  azulStore,
  failingModel,
  flush,
  llmConfig,
  sseChunks,
} from "../../helpers/chat";

// ---------- fixtures ----------

const AZUL_CHUNK: ContextChunk = {
  id: "azul#full",
  gameId: "azul",
  text: AZUL_MANUAL,
  source: "Manual completo",
};
const LLM = llmConfig("mock");
const CACHE = { anthropic: { cacheControl: { type: "ephemeral" } } };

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

/** Model that reports usage with cache, as Anthropic does in the "finish" chunk. */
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

type TestDeps = ChatDeps & { model: MockLanguageModelV2; keysUsed: string[]; modelsUsed: string[] };

/**
 * By default simulates local mode (server key on), for the tests that aren't
 * about the key. `serverApiKey: undefined` simulates the deploy (server key off).
 */
function deps(
  over: Partial<Omit<ChatDeps, "modelFor">> & { model?: MockLanguageModelV2 } = {},
): TestDeps {
  const s = over.store ?? azulStore();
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

let errorSpy: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  errorSpy.mockRestore();
});

// ---------- Anthropic key (F10 · bring your own key) ----------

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
    const d = deps(); // server key on: it still must not be used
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

// ---------- model chosen by the user (F10) ----------
// With their own key, the user pays: they pick any Claude model. With the
// server key (local mode), only the default model, so nobody spends the owner's account on another.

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
    ["provedor sem suporte", "llama-3-70b"],
    ["maiúsculas", "Claude-Opus-5-5"],
    ["maiúscula logo depois do prefixo", "claude-Opus-5-5"],
    ["algo antes do prefixo", "anthropic.claude-opus-5-5"],
    ["espaço no meio", "claude opus"],
    ["só o prefixo", "claude-"],
    ["vazio", ""],
    ["caractere estranho", "claude-opus/../x"],
    ["longo demais", `claude-${"a".repeat(70)}`],
    ["não é texto", 42],
  ])("nome fora dos formatos aceitos (%s) → 400 invalid_model, modelo nunca criado", async (_n, model) => {
    const d = deps({ serverApiKey: undefined });
    const res = await handleChat(d, withModel(model), USER_KEY);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "invalid_model", error: FRIENDLY_ERRORS.invalidModel });
    await flush();
    expect(d.modelsUsed).toEqual([]);
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("chave do servidor + outro modelo → 400 model_needs_own_key, modelo nunca criado", async () => {
    const d = deps(); // local mode, no header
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

  /** Provider error that echoes the key (e.g. "invalid x-api-key: sk-ant-…"). */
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
    expect(errorSpy).toHaveBeenCalled(); // the error is logged…
    const logged = errorSpy.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(logged).toContain("invalid x-api-key"); // …with the useful message…
    expect(logged).not.toContain(USER_KEY); // …but without the key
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
    expect(await res.json()).toEqual({ code: "invalid_request", error: FRIENDLY_ERRORS.invalidRequest });
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });
});

// ---------- per-request limits (F10) ----------
// Each user pays their own tokens, but the server still reads and forwards every request.
// The question has a size cap (2000 characters, the same maxLength as the chat field) and
// only the last 20 messages of the history go to the model.

describe("handleChat · limites por requisição", () => {
  const texts = (prompt: Array<{ content: unknown }>) =>
    prompt.slice(2).map((m) => (m.content as Array<{ text: string }>)[0]!.text);

  /** Alternating conversation u0, a0, u1, a1, … ending with a user message (2n+1 messages). */
  function conversation(userTurns: number) {
    const msgs: unknown[] = [];
    for (let i = 0; i < userTurns; i++) {
      if (i > 0) msgs.push(assistant(`a${i - 1}`, `resposta ${i - 1}`));
      msgs.push(user(`u${i}`, `pergunta ${i}`));
    }
    return msgs;
  }

  it("pergunta com 2000 caracteres → aceita", async () => {
    const d = deps();
    const res = await handleChat(d, body([user("u1", "a".repeat(2000))]));
    expect(res.status).toBe(200);
    await res.text();
    expect(d.model.doStreamCalls).toHaveLength(1);
  });

  it("pergunta com 2001 caracteres → 400 question_too_long, sem buscar o jogo nem criar o modelo", async () => {
    const s = azulStore();
    const retriever = new RecordingRetriever(new FullTextRetriever(s));
    const d = deps({ store: s, retriever });
    const res = await handleChat(d, body([user("u1", "a".repeat(2001))]));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      code: "question_too_long",
      error: FRIENDLY_ERRORS.questionTooLong,
    });
    expect(retriever.questions).toEqual([]);
    expect(d.keysUsed).toEqual([]);
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("soma o texto de todas as parts da pergunta", async () => {
    const d = deps();
    const split = {
      id: "u1",
      role: "user",
      parts: [
        { type: "text", text: "a".repeat(1000) },
        { type: "text", text: "b".repeat(1001) },
      ],
    };
    const res = await handleChat(d, body([split]));
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "question_too_long" });
  });

  it("pergunta antiga acima do limite também é recusada (histórico forjado)", async () => {
    const d = deps();
    const res = await handleChat(
      d,
      body([user("u1", "a".repeat(2001)), assistant("a1", "ok"), user("u2", "Curta?")]),
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ code: "question_too_long" });
  });

  it("resposta do assistente não tem limite (a aula do zero é longa)", async () => {
    const d = deps();
    const res = await handleChat(
      d,
      body([user("u1", "Me ensina?"), assistant("a1", "x".repeat(20000)), user("u2", "E depois?")]),
    );
    expect(res.status).toBe(200);
    await res.text();
    expect(d.model.doStreamCalls).toHaveLength(1);
  });

  it("até 20 mensagens no histórico → todas vão para o modelo", async () => {
    const d = deps();
    const res = await handleChat(d, body(conversation(10))); // 19 messages
    await res.text();
    const sent = texts(d.model.doStreamCalls[0]!.prompt);
    expect(sent).toHaveLength(19);
    expect(sent[0]).toBe("pergunta 0");
    expect(sent.at(-1)).toBe("pergunta 9");
  });

  it("histórico longo → só as últimas mensagens, começando por uma pergunta", async () => {
    const d = deps();
    const res = await handleChat(d, body(conversation(11))); // 21 messages
    await res.text();
    const sent = texts(d.model.doStreamCalls[0]!.prompt);
    // The last 20 start with "resposta 0"; a conversation sent to the model starts with the user.
    expect(sent).toEqual(conversation(11).slice(2).map((m) => (m as ReturnType<typeof user>).parts[0]!.text));
    expect(sent).toHaveLength(19);
    expect(sent[0]).toBe("pergunta 1");
    expect(sent.at(-1)).toBe("pergunta 10");
  });

  it("perguntas seguidas sem resposta (ex.: erros) → exatamente as últimas 20", async () => {
    const d = deps();
    const msgs = Array.from({ length: 25 }, (_, i) => user(`u${i}`, `pergunta ${i}`));
    const res = await handleChat(d, body(msgs));
    await res.text();
    const sent = texts(d.model.doStreamCalls[0]!.prompt);
    expect(sent).toEqual(Array.from({ length: 20 }, (_, i) => `pergunta ${i + 5}`));
  });

  it("histórico bem longo → nunca mais de 20 mensagens, e a última pergunta vai inteira", async () => {
    const d = deps();
    const retriever = new RecordingRetriever(new FullTextRetriever(azulStore()));
    const res = await handleChat({ ...d, retriever }, body(conversation(40)));
    await res.text();
    const sent = texts(d.model.doStreamCalls[0]!.prompt);
    expect(sent).toHaveLength(19);
    expect(sent[0]).toBe("pergunta 30");
    expect(sent.at(-1)).toBe("pergunta 39");
    expect(retriever.questions).toEqual(["pergunta 39"]);
  });
});

// ---------- 404 / 500 ----------

describe("handleChat · erros de jogo/manual", () => {
  it("jogo inexistente → 404 sem chamar retriever nem modelo", async () => {
    const s = azulStore();
    const retriever = new RecordingRetriever(new FullTextRetriever(s));
    const d = deps({ store: s, retriever });
    const res = await handleChat(d, body(undefined, "fantasma"));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ code: "game_not_found", error: FRIENDLY_ERRORS.gameNotFound });
    expect(retriever.questions).toEqual([]);
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("manual inválido → 500 manual_unavailable sem chamar o modelo", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new ManualInvalidError("azul", "clean.md vazio");
      },
    };
    const d = deps({ retriever });
    const res = await handleChat(d, body());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: "manual_unavailable", error: FRIENDLY_ERRORS.manualUnavailable });
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("erro inesperado → 500 internal_error sem vazar a mensagem, e é logado", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new Error("segredo-interno");
      },
    };
    const d = deps({ retriever });
    const res = await handleChat(d, body());
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ code: "internal_error", error: FRIENDLY_ERRORS.internalError });
    expect(text).not.toContain("segredo-interno");
    expect(errorSpy).toHaveBeenCalled();
  });
});

describe("handleChat · erros de jogo/manual em inglês (A2)", () => {
  const EN = friendlyErrors("en");

  it("jogo inexistente → 404 game_not_found em inglês, sem ecoar o id", async () => {
    const res = await handleChat(deps({ store: azulStore() }), { ...(body(undefined, "fantasma") as object), locale: "en" });
    expect(res.status).toBe(404);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ code: "game_not_found", error: EN.gameNotFound });
    expect(text).not.toContain("fantasma");
  });

  it("manual inválido → 500 manual_unavailable em inglês", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new ManualInvalidError("azul", "clean.md vazio");
      },
    };
    const res = await handleChat(deps({ retriever }), { ...(body() as object), locale: "en" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: "manual_unavailable", error: EN.manualUnavailable });
  });

  it("erro inesperado → 500 internal_error em inglês", async () => {
    const retriever: Retriever = {
      getContext: async () => {
        throw new Error("segredo-interno");
      },
    };
    const res = await handleChat(deps({ retriever }), { ...(body() as object), locale: "en" });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ code: "internal_error", error: EN.internalError });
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

  it("RAG (trechos mudam a cada pergunta): o cache vai no system prompt e o bloco do manual fica fora dele", async () => {
    // Phase R: with a retriever that is not stable per game, caching the manual block would only
    // pay the cache write on every question. The stable prefix is the system prompt alone.
    const retriever: Retriever = { stablePerGame: false, getContext: async () => [AZUL_CHUNK] };
    const d = deps({ retriever });
    await (await handleChat(d, body())).text();
    const prompt = d.model.doStreamCalls[0]!.prompt;
    expect(prompt[0]).toEqual({ role: "system", content: SYSTEM_PROMPT, providerOptions: CACHE });
    expect(prompt[1]).toEqual({ role: "system", content: formatManualBlock(AZUL, [AZUL_CHUNK], undefined, true) });
    expect(prompt.filter((m) => m.providerOptions !== undefined)).toEqual([prompt[0]]);
  });

  it("RAG: uma nota fixa depois do bloco pede para não falar da busca; o histórico vem depois dela", async () => {
    // The rag mode used to tell people about "os trechos que tenho". The note lives only in rag
    // mode, after the (uncached) manual block: the system prompt and full_context stay as they are.
    const retriever: Retriever = { stablePerGame: false, getContext: async () => [AZUL_CHUNK] };
    const d = deps({ retriever });
    await (await handleChat(d, body())).text();
    const prompt = d.model.doStreamCalls[0]!.prompt;
    expect(prompt[2]).toEqual({ role: "system", content: PARTIAL_MANUAL_NOTE });
    expect(prompt[3]?.role).toBe("user");
    expect(PARTIAL_MANUAL_NOTE).toMatch(/nunca/i);
    // Eval 2026-12-23: the note and the tags said "trechos", and the bot repeated the word to people.
    expect(PARTIAL_MANUAL_NOTE).not.toMatch(/trecho|contexto|busca/i);
    expect(prompt[1]!.content).not.toMatch(/trecho/i);
    // Eval 2026-12-08: the 2 remaining leaks came in the explanation after the not-found phrase.
    expect(PARTIAL_MANUAL_NOTE).toMatch(/depois da frase de "não encontrado"/);
    expect(PARTIAL_MANUAL_NOTE).toMatch(/"o manual não traz/);
  });

  it("manual inteiro: sem a nota do RAG", async () => {
    const d = deps();
    await (await handleChat(d, body())).text();
    const prompt = d.model.doStreamCalls[0]!.prompt;
    expect(JSON.stringify(prompt)).not.toContain(PARTIAL_MANUAL_NOTE);
    expect(prompt[2]?.role).toBe("user");
  });

  it("passa a última pergunta do usuário para o retriever", async () => {
    const s = azulStore();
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
    expect(infoSpy).toHaveBeenCalledTimes(1); // there was a log, and it has no content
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
      isRetryable: false, // no retry: the test doesn't wait for the SDK's backoff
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

describe("handleChat · erros no idioma do site (Fase L)", () => {
  const EN = friendlyErrors("en");
  const enBody = (over: Record<string, unknown> = {}) => ({ ...body(), locale: "en", ...over });

  it("sem chave, site em inglês → 401 com a mensagem em inglês", async () => {
    const res = await handleChat(deps({ serverApiKey: undefined }), enBody(), null);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "missing_key", error: EN.missingKey });
  });

  it("chave malformada, em inglês → invalid_key em inglês", async () => {
    const res = await handleChat(deps(), enBody(), "sk ant com espaço");
    expect(await res.json()).toEqual({ code: "invalid_key", error: EN.invalidKey });
  });

  it("modelo inválido e modelo sem chave própria, em inglês", async () => {
    const bad = await handleChat(deps(), enBody({ model: "mistral-large" }), USER_KEY);
    expect(await bad.json()).toEqual({ code: "invalid_model", error: EN.invalidModel });
    const own = await handleChat(deps(), enBody({ model: "claude-opus-5-5" }), null);
    expect(await own.json()).toEqual({ code: "model_needs_own_key", error: EN.modelNeedsOwnKey });
  });

  it("pergunta longa demais, em inglês", async () => {
    const res = await handleChat(deps(), enBody({ messages: [user("u1", "a".repeat(2001))] }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "question_too_long", error: EN.questionTooLong });
  });

  it("erro do provedor no stream, em inglês", async () => {
    const error = new APICallError({
      message: "x",
      url: "https://api.example/v1/messages",
      requestBodyValues: {},
      statusCode: 429,
      isRetryable: false,
    });
    const res = await handleChat(deps({ model: failingModel(error) }), enBody());
    const errors = (await sseChunks(res)).filter((c) => c.type === "error");
    expect(errors).toEqual([{ type: "error", errorText: EN.rateLimited }]);
  });

  it("idioma desconhecido ou inválido → português, sem recusar a pergunta", async () => {
    for (const locale of ["fr", 42, null]) {
      const res = await handleChat(deps({ serverApiKey: undefined }), { ...body(), locale }, null);
      expect(await res.json()).toEqual({ code: "missing_key", error: FRIENDLY_ERRORS.missingKey });
    }
    const ok = await handleChat(deps(), { ...body(), locale: "fr" });
    expect(ok.status).toBe(200);
  });

  it("o idioma do site não muda o que vai ao modelo (prompt único, cache intacto)", async () => {
    const pt = deps();
    await (await handleChat(pt, body())).text();
    const en = deps();
    await (await handleChat(en, enBody())).text();
    expect(en.model.doStreamCalls[0]!.prompt).toEqual(pt.model.doStreamCalls[0]!.prompt);
    expect(en.model.doStreamCalls[0]!.prompt[0]).toMatchObject({ role: "system", content: SYSTEM_PROMPT });
  });
});

// ---------- Phase P: Gemini and OpenAI with the user's own key ----------

describe("handleChat · vários provedores (Fase P)", () => {
  const withModel = (model: unknown, over: Record<string, unknown> = {}) => ({ ...body(), model, ...over });
  const G = friendlyErrors("pt-BR", "google");
  const O = friendlyErrors("pt-BR", "openai");

  it.each(["gemini-3.5-flash-lite", "gemini-3.8-flash", "gemini-4-hydrogen", "gemini-3.1-pro-preview", "gpt-6-luna", "gpt-6.1-terra"])(
    "com a própria chave, %s é usado",
    async (model) => {
      const d = deps({ serverApiKey: undefined });
      const res = await handleChat(d, withModel(model), USER_KEY);
      expect(res.status).toBe(200);
      await res.text();
      expect(d.modelsUsed).toEqual([model]);
      expect(d.keysUsed).toEqual([USER_KEY]);
    },
  );

  it.each(["gemini-3.5-flash-lite", "gpt-6-luna"])("%s: o manual vai sem marcação de cache (o provedor faz sozinho)", async (model) => {
    const d = deps({ serverApiKey: undefined });
    await (await handleChat(d, withModel(model), USER_KEY)).text();
    const prompt = d.model.doStreamCalls[0]!.prompt;
    expect(prompt[1]).toEqual({ role: "system", content: formatManualBlock(AZUL, [AZUL_CHUNK]) });
    expect(prompt.every((m) => m.providerOptions === undefined)).toBe(true);
  });

  it("o prompt e o manual são os mesmos para qualquer provedor (um prompt só)", async () => {
    const a = deps({ serverApiKey: undefined });
    await (await handleChat(a, withModel("claude-haiku-5-5"), USER_KEY)).text();
    const g = deps({ serverApiKey: undefined });
    await (await handleChat(g, withModel("gemini-3.5-flash-lite"), USER_KEY)).text();
    expect(g.model.doStreamCalls[0]!.prompt.map((m) => m.content)).toEqual(
      a.model.doStreamCalls[0]!.prompt.map((m) => m.content),
    );
  });

  it("o effort da config vai no formato de cada provedor", async () => {
    const g = deps({ serverApiKey: undefined, llm: { ...LLM, effort: "low" } });
    await (await handleChat(g, withModel("gemini-3.5-flash-lite"), USER_KEY)).text();
    expect(g.model.doStreamCalls[0]!.providerOptions).toEqual({ google: { thinkingConfig: { thinkingLevel: "low" } } });
    const o = deps({ serverApiKey: undefined, llm: { ...LLM, effort: "low" } });
    await (await handleChat(o, withModel("gpt-6-luna"), USER_KEY)).text();
    expect(o.model.doStreamCalls[0]!.providerOptions).toEqual({ openai: { reasoningEffort: "low" } });
  });

  it("sem chave e com um modelo Gemini → a mensagem pede a chave do Google", async () => {
    const res = await handleChat(deps({ serverApiKey: undefined }), withModel("gemini-3.5-flash-lite"), null);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "missing_key", error: G.missingKey });
  });

  it("nome com espaços nas pontas: o provedor é reconhecido do mesmo jeito", async () => {
    const res = await handleChat(deps({ serverApiKey: undefined }), withModel("  gemini-3.5-flash-lite "), null);
    expect(await res.json()).toEqual({ code: "missing_key", error: G.missingKey });
  });

  it("chave malformada com um modelo da OpenAI → a mensagem cita a OpenAI", async () => {
    const res = await handleChat(deps(), withModel("gpt-6-luna"), "sk com espaço");
    expect(await res.json()).toEqual({ code: "invalid_key", error: O.invalidKey });
  });

  it("chave do servidor (Anthropic) + modelo Gemini → model_needs_own_key, citando o Google", async () => {
    const d = deps();
    const res = await handleChat(d, withModel("gemini-3.5-flash-lite"), null);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "model_needs_own_key", error: G.modelNeedsOwnKey });
    await flush();
    expect(d.model.doStreamCalls).toHaveLength(0);
  });

  it("erro do provedor no stream usa a mensagem do provedor do modelo", async () => {
    const error = new APICallError({
      message: "x",
      url: "https://api.example",
      requestBodyValues: {},
      statusCode: 401,
      isRetryable: false,
    });
    const d = deps({ serverApiKey: undefined, model: failingModel(error) });
    const res = await handleChat(d, withModel("gpt-6-luna"), USER_KEY);
    const errors = (await sseChunks(res)).filter((c) => c.type === "error");
    expect(errors).toEqual([{ type: "error", errorText: O.keyRejected }]);
  });

  it("em inglês, com o Gemini", async () => {
    const res = await handleChat(deps({ serverApiKey: undefined }), withModel("gemini-4-hydrogen", { locale: "en" }), null);
    expect(await res.json()).toEqual({ code: "missing_key", error: friendlyErrors("en", "google").missingKey });
  });
});
