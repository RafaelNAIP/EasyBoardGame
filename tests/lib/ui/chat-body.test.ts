import { describe, expect, it } from "vitest";
import { chatRequestBody, newSessionId } from "@/lib/ui/chat-body";
import { chatSessionId } from "@/lib/server/chat-handler";

// Phase X: an anonymous session id (no cookie, no storage) goes with every request of a
// conversation, so a feature flag keeps the same variant for the whole chat.
describe("chatRequestBody", () => {
  it("sem chave própria: jogo, idioma e sessão (o modelo não vai)", () => {
    expect(chatRequestBody({ gameId: "azul", locale: "pt-BR", apiKey: "", model: "claude-opus-5-5", sessionId: "s-123" })).toEqual({
      gameId: "azul",
      locale: "pt-BR",
      sessionId: "s-123",
    });
  });

  it("com chave própria: o modelo vai junto, e a chave nunca vai no corpo", () => {
    const body = chatRequestBody({ gameId: "azul", locale: "en", apiKey: "sk-ant-x", model: "claude-opus-5-5", sessionId: "s-123" });
    expect(body).toEqual({ gameId: "azul", locale: "en", model: "claude-opus-5-5", sessionId: "s-123" });
    expect(JSON.stringify(body)).not.toContain("sk-ant-x");
  });
});

describe("newSessionId", () => {
  it("é aleatório e o servidor aceita o formato", () => {
    const a = newSessionId();
    const b = newSessionId();
    expect(a).not.toBe(b);
    expect(chatSessionId({ sessionId: a })).toBe(a);
  });
});
