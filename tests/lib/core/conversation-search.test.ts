import { describe, expect, it } from "vitest";
import { conversationSearchText } from "@/lib/core/context";

// Stage 2 (RAG): "e se ele estiver ferido?" says nothing about who "ele" is, so the search also gets the
// question before it. Only the user's words: never the bot's answers.
const user = (content: string) => ({ role: "user", content });
const bot = (content: string) => ({ role: "assistant", content });

describe("conversationSearchText · o que a busca recebe numa conversa", () => {
  it("pergunta única → só ela", () => {
    expect(conversationSearchText([user("O que o Mute faz?")])).toBe("O que o Mute faz?");
  });

  it("continuação → a pergunta atual primeiro e a anterior depois, sem a resposta do bot", () => {
    expect(conversationSearchText([user("O que o Mute faz?"), bot("RESPOSTA"), user("E se ele estiver ferido?")])).toBe(
      "E se ele estiver ferido?\nO que o Mute faz?",
    );
  });

  it("conversa longa → só a anterior, não todas", () => {
    expect(conversationSearchText([user("A?"), bot("a"), user("B?"), bot("b"), user("C?")])).toBe("C?\nB?");
  });

  it("a mesma pergunta repetida → uma vez só", () => {
    expect(conversationSearchText([user("Como vence?"), bot("x"), user("Como vence?")])).toBe("Como vence?");
  });

  it("anterior que era uma aula do zero, ou vazia → não entra (não diz do que se fala)", () => {
    expect(conversationSearchText([user("Me ensina a jogar do zero"), bot("aula"), user("E o tiro?")])).toBe("E o tiro?");
    expect(conversationSearchText([user("  "), bot("x"), user("E o tiro?")])).toBe("E o tiro?");
  });

  it("sem pergunta → vazio", () => {
    expect(conversationSearchText([])).toBe("");
    expect(conversationSearchText([bot("oi")])).toBe("");
  });
});
