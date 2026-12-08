import { describe, expect, it } from "vitest";
import { chatQuestion } from "@/lib/server/chat-handler";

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
