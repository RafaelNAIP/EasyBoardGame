import { describe, expect, it } from "vitest";
import { chatQuestion, chatSessionId } from "@/lib/server/chat-handler";

// Phase R: the route picks the retrieval mode before handleChat, so it needs the question.
const user = (id: string, text: string) => ({ id, role: "user", parts: [{ type: "text", text }] });
const assistant = (id: string, text: string) => ({ id, role: "assistant", parts: [{ type: "text", text }] });

describe("chatQuestion", () => {
  it("devolve o texto da última mensagem do usuário", () => {
    const body = { gameId: "azul", messages: [user("u1", "Como vence?"), assistant("a1", "Pontos."), user("u2", "Me ensina a jogar")] };
    expect(chatQuestion(body)).toBe("Me ensina a jogar");
  });

  it("junta as partes de texto da mensagem", () => {
    const body = { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Me ensina " }, { type: "text", text: "a jogar" }] }] };
    expect(chatQuestion(body)).toBe("Me ensina a jogar");
  });

  it("corpo inválido, vazio ou sem mensagem do usuário → ''", () => {
    expect(chatQuestion(null)).toBe("");
    expect(chatQuestion({ gameId: "azul" })).toBe("");
    expect(chatQuestion("texto")).toBe("");
    expect(chatQuestion({ gameId: "azul", messages: [assistant("a1", "oi")] })).toBe("");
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
