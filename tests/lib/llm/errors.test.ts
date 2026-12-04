import { describe, expect, it } from "vitest";
import { APICallError, RetryError } from "ai";
import { FRIENDLY_ERRORS, friendlyErrorMessage } from "@/lib/llm/errors";
import { friendlyErrors } from "@/lib/llm/friendly-errors";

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

  // F10 (BYOK): the 401 used to fall into the generic message because the key was the server's. Now the key is
  // the user's, and "Anthropic rejected your key" is what they need to see.
  it("outros status (500, 400, 422, sem status) → mensagem genérica", () => {
    expect(friendlyErrorMessage(apiError(500))).toBe(FRIENDLY_ERRORS.generic);
    expect(friendlyErrorMessage(apiError(400))).toBe(FRIENDLY_ERRORS.generic);
    expect(friendlyErrorMessage(apiError(422))).toBe(FRIENDLY_ERRORS.generic);
    expect(friendlyErrorMessage(apiError(undefined))).toBe(FRIENDLY_ERRORS.generic);
  });

  // F10, free model choice: the user can type a model that doesn't exist. Anthropic answers 404.
  it("404 (modelo não existe) → mensagem de modelo não encontrado", () => {
    expect(friendlyErrorMessage(apiError(404))).toBe(FRIENDLY_ERRORS.modelNotFound);
  });

  it("401 (chave recusada pela Anthropic) → mensagem de chave recusada", () => {
    expect(friendlyErrorMessage(apiError(401))).toBe(FRIENDLY_ERRORS.keyRejected);
  });

  it("403 (chave sem permissão) → mensagem de permissão", () => {
    expect(friendlyErrorMessage(apiError(403))).toBe(FRIENDLY_ERRORS.forbidden);
  });

  it("402 (cobrança) → mensagem de sem saldo", () => {
    expect(friendlyErrorMessage(apiError(402))).toBe(FRIENDLY_ERRORS.noCredit);
  });

  it("400 com 'credit balance is too low' no corpo → sem saldo", () => {
    const err = new APICallError({
      message: "Bad Request",
      url: "https://api.example/v1/messages",
      requestBodyValues: {},
      statusCode: 400,
      responseBody:
        '{"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}',
    });
    expect(friendlyErrorMessage(err)).toBe(FRIENDLY_ERRORS.noCredit);
  });

  it("'credit balance' só no corpo de um 400; 500 com o mesmo texto continua genérica", () => {
    const err = new APICallError({
      message: "x",
      url: "https://api.example/v1/messages",
      requestBodyValues: {},
      statusCode: 500,
      responseBody: "credit balance is too low",
    });
    expect(friendlyErrorMessage(err)).toBe(FRIENDLY_ERRORS.generic);
  });

  it("401 dentro do RetryError também vira chave recusada", () => {
    const retry = new RetryError({
      message: "Failed",
      reason: "maxRetriesExceeded",
      errors: [apiError(500), apiError(401)],
    });
    expect(friendlyErrorMessage(retry)).toBe(FRIENDLY_ERRORS.keyRejected);
  });

  it.each([
    ["authentication_error", "keyRejected"],
    ["permission_error", "forbidden"],
    ["billing_error", "noCredit"],
    ["not_found_error", "modelNotFound"],
  ] as const)("erro no meio do stream ({ type: '%s' }) → %s", (type, key) => {
    expect(friendlyErrorMessage({ type, message: SECRET })).toBe(FRIENDLY_ERRORS[key]);
  });

  it("erro no meio do stream com outro type (api_error, invalid_request_error) → genérica", () => {
    for (const type of ["api_error", "invalid_request_error", ""]) {
      expect(friendlyErrorMessage({ type, message: SECRET })).toBe(FRIENDLY_ERRORS.generic);
    }
  });

  it("as mensagens novas são distintas entre si e das antigas", () => {
    const all = Object.values(FRIENDLY_ERRORS);
    expect(new Set(all).size).toBe(all.length);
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

describe("friendlyErrorMessage · idioma do site", () => {
  const EN = friendlyErrors("en");

  it.each([
    [401, EN.keyRejected],
    [404, EN.modelNotFound],
    [429, EN.rateLimited],
    [529, EN.overloaded],
    [500, EN.generic],
  ])("em inglês, status %s → mensagem em inglês", (status, expected) => {
    expect(friendlyErrorMessage(apiError(status), "en")).toBe(expected);
  });

  it("erro no meio do stream, em inglês", () => {
    expect(friendlyErrorMessage({ type: "overloaded_error" }, "en")).toBe(EN.overloaded);
    expect(friendlyErrorMessage(new Error(SECRET), "en")).toBe(EN.generic);
  });

  it("sem idioma → português", () => {
    expect(friendlyErrorMessage(apiError(429))).toBe(FRIENDLY_ERRORS.rateLimited);
  });
});

// Phase P: the same statuses, with the message of the provider that answered; and the ways
// OpenAI and Gemini report "no credit" and "bad key".
describe("friendlyErrorMessage · por provedor (Fase P)", () => {
  const G = friendlyErrors("pt-BR", "google");
  const O = friendlyErrors("pt-BR", "openai");
  const bodyError = (statusCode: number, responseBody: string) =>
    new APICallError({ message: "x", url: "https://api.example", requestBodyValues: {}, statusCode, responseBody });

  it("401 com o Gemini → o Google não aceitou a chave", () => {
    expect(friendlyErrorMessage(apiError(401), "pt-BR", "google")).toBe(G.keyRejected);
  });

  it("403 com a OpenAI → sem permissão, citando a OpenAI", () => {
    expect(friendlyErrorMessage(apiError(403), "pt-BR", "openai")).toBe(O.forbidden);
  });

  it("OpenAI sem crédito chega como 429: credit_balance_exhausted ou insufficient_quota → sem saldo", () => {
    expect(friendlyErrorMessage(bodyError(429, '{"error":{"code":"credit_balance_exhausted"}}'), "pt-BR", "openai")).toBe(
      O.noCredit,
    );
    expect(friendlyErrorMessage(bodyError(429, '{"error":{"code":"insufficient_quota"}}'), "pt-BR", "openai")).toBe(
      O.noCredit,
    );
  });

  it("429 comum continua sendo limite", () => {
    expect(friendlyErrorMessage(bodyError(429, '{"error":{"code":"rate_limit_exceeded"}}'), "pt-BR", "openai")).toBe(
      O.rateLimited,
    );
  });

  it("Gemini recusa a chave com 400 'API key not valid' → chave recusada", () => {
    expect(
      friendlyErrorMessage(bodyError(400, '{"error":{"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}'), "pt-BR", "google"),
    ).toBe(G.keyRejected);
    expect(friendlyErrorMessage(bodyError(400, '{"reason":"API_KEY_INVALID"}'), "pt-BR", "google")).toBe(G.keyRejected);
  });

  it("400 sem essas frases continua genérica", () => {
    expect(friendlyErrorMessage(bodyError(400, '{"error":{"message":"bad request"}}'), "pt-BR", "google")).toBe(
      G.generic,
    );
  });

  it("em inglês, com o provedor", () => {
    expect(friendlyErrorMessage(apiError(401), "en", "openai")).toBe(friendlyErrors("en", "openai").keyRejected);
  });
});
