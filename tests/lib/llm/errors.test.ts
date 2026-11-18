import { describe, expect, it } from "vitest";
import { APICallError, RetryError } from "ai";
import { FRIENDLY_ERRORS, friendlyErrorMessage } from "@/lib/llm/errors";

const SECRET = "detalhe-interno-do-provedor sk-ant-xxx";

function apiError(statusCode: number | undefined): APICallError {
  return new APICallError({
    message: SECRET,
    url: "https://api.example/v1/messages",
    requestBodyValues: {},
    statusCode,
    responseBody: SECRET,
  });
}

describe("friendlyErrorMessage", () => {
  it("429 → mensagem de limite de requisições", () => {
    expect(friendlyErrorMessage(apiError(429))).toBe(FRIENDLY_ERRORS.rateLimited);
  });

  it("529 (overloaded da Anthropic) → mensagem de sobrecarga", () => {
    expect(friendlyErrorMessage(apiError(529))).toBe(FRIENDLY_ERRORS.overloaded);
  });

  it("503 → mensagem de sobrecarga", () => {
    expect(friendlyErrorMessage(apiError(503))).toBe(FRIENDLY_ERRORS.overloaded);
  });

  it("outros status (500, 401, sem status) → mensagem genérica", () => {
    expect(friendlyErrorMessage(apiError(500))).toBe(FRIENDLY_ERRORS.generic);
    expect(friendlyErrorMessage(apiError(401))).toBe(FRIENDLY_ERRORS.generic);
    expect(friendlyErrorMessage(apiError(undefined))).toBe(FRIENDLY_ERRORS.generic);
  });

  it("desembrulha o RetryError (o SDK embrulha após esgotar os retries)", () => {
    const retry429 = new RetryError({
      message: "Failed after 3 attempts",
      reason: "maxRetriesExceeded",
      errors: [apiError(500), apiError(429)],
    });
    const retry529 = new RetryError({
      message: "Failed after 3 attempts",
      reason: "maxRetriesExceeded",
      errors: [apiError(429), apiError(529)],
    });
    expect(friendlyErrorMessage(retry429)).toBe(FRIENDLY_ERRORS.rateLimited);
    expect(friendlyErrorMessage(retry529)).toBe(FRIENDLY_ERRORS.overloaded);
  });

  it("erro no meio do stream ({ type: 'overloaded_error' }) → sobrecarga", () => {
    expect(friendlyErrorMessage({ type: "overloaded_error", message: SECRET })).toBe(
      FRIENDLY_ERRORS.overloaded,
    );
  });

  it("erro no meio do stream ({ type: 'rate_limit_error' }) → limite", () => {
    expect(friendlyErrorMessage({ type: "rate_limit_error", message: SECRET })).toBe(
      FRIENDLY_ERRORS.rateLimited,
    );
  });

  it("Error comum, string, null e objeto qualquer → genérica, sem vazar o conteúdo", () => {
    for (const err of [new Error(SECRET), SECRET, null, undefined, { foo: SECRET }]) {
      const msg = friendlyErrorMessage(err);
      expect(msg).toBe(FRIENDLY_ERRORS.generic);
      expect(msg).not.toContain("sk-ant");
    }
  });
});
