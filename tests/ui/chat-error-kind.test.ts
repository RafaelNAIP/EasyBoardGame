import { describe, expect, it } from "vitest";
import { chatErrorKind } from "@/lib/ui/chat-error";
import { friendlyErrors } from "@/lib/llm/friendly-errors";

// Phase M: chat_error carries only the KIND of error (a friendly-message key), never the text:
// it may come from the provider and the analytics must not receive it.
describe("chatErrorKind", () => {
  it("mensagem amigável no meio do stream → a chave dela, em qualquer idioma e provedor", () => {
    expect(chatErrorKind(new Error(friendlyErrors("pt-BR").rateLimited))).toBe("rateLimited");
    expect(chatErrorKind(new Error(friendlyErrors("en", "google").keyRejected))).toBe("keyRejected");
    expect(chatErrorKind(new Error(friendlyErrors("pt-BR", "openai").noCredit))).toBe("noCredit");
  });

  it("erro HTTP com JSON cujo `error` é amigável → a chave dele", () => {
    const body = JSON.stringify({ code: "missing_key", error: friendlyErrors("en").missingKey });
    expect(chatErrorKind(new Error(body))).toBe("missingKey");
  });

  it("qualquer outra coisa → generic (o texto desconhecido nunca vira o tipo)", () => {
    expect(chatErrorKind(new Error("Anthropic said: sk-ant-abc123 is invalid"))).toBe("generic");
    expect(chatErrorKind(new Error(JSON.stringify({ error: "Erro interno" })))).toBe("generic");
    expect(chatErrorKind("falhou")).toBe("generic");
    expect(chatErrorKind(undefined)).toBe("generic");
  });
});
