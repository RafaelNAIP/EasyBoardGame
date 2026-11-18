import { describe, expect, it } from "vitest";
import { chatErrorMessage } from "@/lib/ui/chat-error";
import { FRIENDLY_ERRORS } from "@/lib/llm/friendly-errors";

describe("chatErrorMessage", () => {
  it.each(Object.values(FRIENDLY_ERRORS))("mensagem amigável do servidor passa intacta: %s", (msg) => {
    expect(chatErrorMessage(new Error(msg))).toBe(msg);
  });

  it("corpo JSON de erro HTTP (400/404/500) → genérica, sem mostrar JSON", () => {
    const msg = chatErrorMessage(new Error('{"error":"Jogo não encontrado: fantasma"}'));
    expect(msg).toBe(FRIENDLY_ERRORS.generic);
  });

  it("erro de rede do navegador → genérica", () => {
    expect(chatErrorMessage(new TypeError("Failed to fetch"))).toBe(FRIENDLY_ERRORS.generic);
  });

  it("valores que não são Error → genérica", () => {
    for (const e of [undefined, null, "texto", 42, {}]) expect(chatErrorMessage(e)).toBe(FRIENDLY_ERRORS.generic);
  });

  it("mensagem amigável com espaços em volta ainda é reconhecida", () => {
    expect(chatErrorMessage(new Error(`  ${FRIENDLY_ERRORS.overloaded}\n`))).toBe(FRIENDLY_ERRORS.overloaded);
  });
});
