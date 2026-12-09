import { describe, expect, it } from "vitest";
import { APICallError } from "ai";
import { loggableError, redact } from "@/lib/server/log";

// The provider may echo the API key in its errors; only these cleaned versions reach the log.
const KEY = "sk-ant-usuario-1111";

describe("redact", () => {
  it("troca toda ocorrência da chave por [chave]", () => {
    expect(redact(`a ${KEY} b ${KEY}`, KEY)).toBe("a [chave] b [chave]");
  });

  it("texto sem a chave fica igual", () => {
    expect(redact("nada a esconder", KEY)).toBe("nada a esconder");
  });
});

describe("loggableError", () => {
  it("Error comum → nome · mensagem, sem a chave", () => {
    expect(loggableError(new Error(`falhou com ${KEY}`), KEY)).toBe("Error · falhou com [chave]");
  });

  it("erro do provedor → nome · status · mensagem; o corpo cru não entra", () => {
    const error = new APICallError({
      message: `invalid x-api-key: ${KEY}`,
      url: "https://api.example/v1/messages",
      requestBodyValues: { apiKey: KEY },
      statusCode: 401,
      responseBody: `{"error":"corpo-cru ${KEY}"}`,
      isRetryable: false,
    });
    const logged = loggableError(error, KEY);
    expect(logged).toBe("AI_APICallError · status 401 · invalid x-api-key: [chave]");
    expect(logged).not.toContain("corpo-cru");
  });

  it("valor que não é Error → texto dele, sem a chave", () => {
    expect(loggableError(`string com ${KEY}`, KEY)).toBe("string com [chave]");
    expect(loggableError(42, KEY)).toBe("42");
  });
});
