import { describe, expect, it } from "vitest";
import { parseChatRequest, type ChatRequest, type ChatRequestDeps } from "@/lib/server/chat-request";
import { friendlyErrors } from "@/lib/llm/friendly-errors";
import { SERVER_KEY, USER_KEY } from "../../helpers/chat";

// Phase G2: which key serves a request. Order: the person's own key (header), the server's (local
// mode), the free test's, then 401. A malformed own key never falls to the free test. The free
// test has ONE model, whatever the server is configured with.

const FREE_KEY = "sk-ant-free-key-0000";
const user = (id: string, parts: unknown[]) => ({ id, role: "user", parts });
const text = (t: string) => ({ type: "text", text: t });
const body = (extra: Record<string, unknown> = {}) => ({ gameId: "azul", messages: [user("u1", [text("Como vence?")])], ...extra });

const LLM = { provider: "anthropic", model: "claude-haiku-5-5" } as const;
const FREE_ON: ChatRequestDeps = { llm: LLM, freeApiKey: FREE_KEY };

function ok(b: unknown, header: string | null, deps: ChatRequestDeps): ChatRequest {
  const p = parseChatRequest(b, header, deps);
  if (!p.ok) throw new Error(`esperava sucesso, veio ${p.response.status}`);
  return p.request;
}
async function fail(b: unknown, header: string | null, deps: ChatRequestDeps) {
  const p = parseChatRequest(b, header, deps);
  if (p.ok) throw new Error("esperava erro");
  return { status: p.response.status, json: (await p.response.json()) as { code: string; error: string } };
}

describe("parseChatRequest · ordem das chaves com o grátis (G2)", () => {
  it("chave própria no header vence tudo e não é marcada como grátis", () => {
    const r = ok(body(), USER_KEY, { ...FREE_ON, serverApiKey: SERVER_KEY });
    expect(r.apiKey).toBe(USER_KEY);
    expect(r.free).toBeUndefined();
  });

  it("sem header, a chave do servidor (modo local) vence o grátis", () => {
    const r = ok(body(), null, { ...FREE_ON, serverApiKey: SERVER_KEY });
    expect(r.apiKey).toBe(SERVER_KEY);
    expect(r.free).toBeUndefined();
  });

  it("sem header nem servidor, o grátis serve", () => {
    const r = ok(body(), null, FREE_ON);
    expect(r).toMatchObject({ apiKey: FREE_KEY, model: "claude-haiku-5-5", provider: "anthropic", free: true });
  });

  it("header em branco conta como sem chave → grátis", () => {
    expect(ok(body(), "   ", FREE_ON).free).toBe(true);
  });

  it("chave própria malformada → 401 invalid_key, nunca cai no grátis", async () => {
    const r = await fail(body(), "sk com espaço", FREE_ON);
    expect(r.status).toBe(401);
    expect(r.json.code).toBe("invalid_key");
  });

  it("grátis desligado ou fora de oferta (outro Origin) → o 401 missing_key de hoje", async () => {
    const r = await fail(body(), null, { llm: LLM });
    expect(r).toEqual({ status: 401, json: { code: "missing_key", error: friendlyErrors(undefined).missingKey } });
  });
});

describe("parseChatRequest · modelo fixo no grátis (G2)", () => {
  it("não depende de LLM_MODEL nem de LLM_PROVIDER do servidor", () => {
    const deps: ChatRequestDeps = { freeApiKey: FREE_KEY, llm: { provider: "google", model: "gemini-3.5-flash-lite" } };
    expect(ok(body(), null, deps)).toMatchObject({ model: "claude-haiku-5-5", provider: "anthropic", free: true });
  });

  it("pedir outro modelo → 400 model_needs_own_key (o que já existe)", async () => {
    for (const model of ["claude-opus-5-5", "gpt-6-luna", "gemini-3.5-flash-lite"]) {
      const r = await fail(body({ model }), null, FREE_ON);
      expect(r.status, model).toBe(400);
      expect(r.json.code, model).toBe("model_needs_own_key");
    }
  });

  it("pedir o próprio Haiku 5.5 é aceito", () => {
    expect(ok(body({ model: "claude-haiku-5-5" }), null, FREE_ON).model).toBe("claude-haiku-5-5");
  });

  it("modelo com formato inválido segue dando 400 invalid_model", async () => {
    expect((await fail(body({ model: "???" }), null, FREE_ON)).json.code).toBe("invalid_model");
  });
});

describe("parseChatRequest · validação continua valendo no grátis", () => {
  it("corpo inválido → 400 invalid_request (a reserva nem chega a existir)", async () => {
    expect(await fail({ gameId: "azul" }, null, FREE_ON)).toMatchObject({ status: 400, json: { code: "invalid_request" } });
    expect(await fail(null, null, FREE_ON)).toMatchObject({ status: 400, json: { code: "invalid_request" } });
  });

  it("pergunta longa demais → 400 question_too_long", async () => {
    const r = await fail({ gameId: "azul", messages: [user("u1", [text("x".repeat(2001))])] }, null, FREE_ON);
    expect(r).toMatchObject({ status: 400, json: { code: "question_too_long" } });
  });
});

describe("parseChatRequest · histórico do grátis (G2)", () => {
  const forged = [
    user("u1", [{ type: "file", mediaType: "application/pdf", url: "data:application/pdf;base64,AAAA" }, text("oi")]),
    { id: "a1", role: "assistant", parts: [{ type: "reasoning", text: "x" }, text("olá")] },
    user("u2", [text("Como vence?")]),
  ];

  it("só partes de texto vão para o modelo", () => {
    const r = ok({ gameId: "azul", messages: forged }, null, FREE_ON);
    expect(r.history).toEqual([
      user("u1", [text("oi")]),
      { id: "a1", role: "assistant", parts: [text("olá")] },
      user("u2", [text("Como vence?")]),
    ]);
    expect(r.question).toBe("Como vence?");
  });

  it("até 12.000 caracteres, descartando o mais antigo; a pergunta fica", () => {
    const messages = [
      user("u1", [text("a".repeat(2000))]),
      { id: "a1", role: "assistant", parts: [text("b".repeat(9000))] },
      user("u2", [text("c".repeat(2000))]),
    ];
    const r = ok({ gameId: "azul", messages }, null, FREE_ON);
    expect(r.history.map((m) => m.id)).toEqual(["u2"]);
  });

  it("com chave própria o histórico NÃO é mexido (nada muda para quem paga)", () => {
    const r = ok({ gameId: "azul", messages: forged }, USER_KEY, FREE_ON);
    expect(r.history).toEqual(forged);
  });
});
