import { describe, expect, it } from "vitest";
import { chatSessionId, parseChatRequest, type ChatRequest, type ChatRequestDeps } from "@/lib/server/chat-request";
import { FRIENDLY_ERRORS, friendlyErrors } from "@/lib/llm/friendly-errors";
import { SERVER_KEY, USER_KEY } from "../../helpers/chat";

// The /api/chat body is parsed ONCE: the route uses the result to pick the flags and handleChat
// answers from it. The status/code matrix of every error is also covered end to end in
// chat-handler.test.ts; here are the parsed fields and the order of the checks.

const user = (id: string, text: string) => ({ id, role: "user", parts: [{ type: "text", text }] });
const assistant = (id: string, text: string) => ({ id, role: "assistant", parts: [{ type: "text", text }] });

const LOCAL: ChatRequestDeps = { serverApiKey: SERVER_KEY, llm: { provider: "anthropic", model: "claude-haiku-5-5" } };
const DEPLOY: ChatRequestDeps = { llm: LOCAL.llm };

/** Parses and expects success. */
function request(body: unknown, header: string | null = USER_KEY, deps = LOCAL): ChatRequest {
  const parsed = parseChatRequest(body, header, deps);
  if (!parsed.ok) throw new Error(`esperava sucesso, veio ${parsed.response.status}`);
  return parsed.request;
}

/** Parses and expects the error Response. */
function failure(body: unknown, header: string | null = USER_KEY, deps = LOCAL): Response {
  const parsed = parseChatRequest(body, header, deps);
  if (parsed.ok) throw new Error("esperava erro, veio sucesso");
  return parsed.response;
}

describe("parseChatRequest · sucesso", () => {
  it("devolve jogo, chave, modelo, provedor, idioma, histórico, pergunta e sessão", () => {
    const sessionId = "3f2b9c1e-8a4d-4c2b-9f1e-2a7d6b5c4e3f";
    const messages = [user("u1", "Como vence?"), assistant("a1", "Pontos."), user("u2", "E o empate?")];
    expect(request({ gameId: "azul", locale: "en", model: " gpt-6-luna ", sessionId, messages }, ` ${USER_KEY} `)).toEqual({
      gameId: "azul",
      apiKey: USER_KEY,
      model: "gpt-6-luna",
      provider: "openai",
      locale: "en",
      history: messages,
      question: "E o empate?",
      sessionId,
    });
  });

  it("sem modelo nem header: chave e modelo do servidor", () => {
    const r = request({ gameId: "azul", messages: [user("u1", "oi")] }, null);
    expect(r).toMatchObject({ apiKey: SERVER_KEY, model: "claude-haiku-5-5", provider: "anthropic", locale: undefined, sessionId: null });
  });

  it("histórico longo → só as últimas 20, começando por uma pergunta; a pergunta é a do corpo inteiro", () => {
    const messages: unknown[] = [];
    for (let i = 0; i < 11; i++) {
      if (i > 0) messages.push(assistant(`a${i - 1}`, `resposta ${i - 1}`));
      messages.push(user(`u${i}`, `pergunta ${i}`));
    }
    const r = request({ gameId: "azul", messages });
    expect(r.history).toEqual(messages.slice(2));
    expect(r.question).toBe("pergunta 10");
  });
});

describe("parseChatRequest · erros, na ordem em que são conferidos", () => {
  it("chave vem antes de tudo: sem chave, até corpo inválido dá 401 missing_key", async () => {
    const res = failure(null, null, DEPLOY);
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "missing_key", error: FRIENDLY_ERRORS.missingKey });
  });

  it("chave malformada → 401 invalid_key, mesmo com a do servidor ligada", async () => {
    const res = failure({ gameId: "azul", messages: [user("u1", "oi")] }, "sk com espaço");
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "invalid_key", error: FRIENDLY_ERRORS.invalidKey });
  });

  it("corpo inválido → 400 invalid_request, sem expor os problemas do schema (D3)", async () => {
    const res = failure({ gameId: "../segredo", messages: [user("u1", "oi")] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "invalid_request", error: FRIENDLY_ERRORS.invalidRequest });
  });

  it("corpo inválido em inglês → invalid_request com a mensagem em inglês", async () => {
    const res = failure({ gameId: "../segredo", locale: "en", messages: [user("u1", "oi")] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "invalid_request", error: friendlyErrors("en").invalidRequest });
  });

  it("modelo inválido → 400 invalid_model", async () => {
    const res = failure({ gameId: "azul", model: "llama-3-70b", messages: [user("u1", "oi")] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "invalid_model", error: FRIENDLY_ERRORS.invalidModel });
  });

  it("chave do servidor + outro modelo → 400 model_needs_own_key, no idioma e provedor pedidos", async () => {
    const res = failure({ gameId: "azul", locale: "en", model: "gemini-3.5-flash-lite", messages: [user("u1", "oi")] }, null);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({
      code: "model_needs_own_key",
      error: friendlyErrors("en", "google").modelNeedsOwnKey,
    });
  });

  it("pergunta acima do limite (mesmo antiga) → 400 question_too_long", async () => {
    const res = failure({ gameId: "azul", messages: [user("u1", "a".repeat(2001)), assistant("a1", "ok"), user("u2", "Curta?")] });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ code: "question_too_long", error: FRIENDLY_ERRORS.questionTooLong });
  });
});

// Phase R: the route picks the retrieval mode before handleChat, so it needs the question.
// (Moved from chat-question.test.ts: chatQuestion(body) became the `question` of the parse.)
describe("pergunta para a rota (antigo chatQuestion)", () => {
  const question = (body: unknown) => request(body).question;

  it("devolve o texto da última mensagem do usuário", () => {
    const body = { gameId: "azul", messages: [user("u1", "Como vence?"), assistant("a1", "Pontos."), user("u2", "Me ensina a jogar")] };
    expect(question(body)).toBe("Me ensina a jogar");
  });

  it("junta as partes de texto da mensagem", () => {
    const body = { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Me ensina " }, { type: "text", text: "a jogar" }] }] };
    expect(question(body)).toBe("Me ensina a jogar");
  });

  it("corpo inválido ou vazio → 400 (a rota para antes de escolher o modo); sem mensagem do usuário → ''", () => {
    expect(failure(null).status).toBe(400);
    expect(failure({ gameId: "azul" }).status).toBe(400);
    expect(failure("texto").status).toBe(400);
    expect(question({ gameId: "azul", messages: [assistant("a1", "oi")] })).toBe("");
  });
});

// Phase X: the session id picks the flag variant; anything odd falls back to the IP (null).
describe("chatSessionId", () => {
  const uuid = "3f2b9c1e-8a4d-4c2b-9f1e-2a7d6b5c4e3f";

  it("id válido → o próprio id", () => {
    expect(chatSessionId({ gameId: "azul", sessionId: uuid })).toBe(uuid);
  });

  it.each([
    ["ausente", { gameId: "azul" }],
    ["curto demais", { sessionId: "abc" }],
    ["longo demais", { sessionId: "a".repeat(65) }],
    ["com espaço ou símbolo", { sessionId: "3f2b9c1e 8a4d<script>" }],
    ["não é texto", { sessionId: 12345678901234567 }],
    ["corpo nulo", null],
    ["corpo texto", "x"],
  ])("%s → null", (_name, body) => {
    expect(chatSessionId(body)).toBeNull();
  });
});
