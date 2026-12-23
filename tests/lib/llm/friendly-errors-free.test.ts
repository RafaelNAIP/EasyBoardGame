import { describe, expect, it } from "vitest";
import { APICallError, RetryError } from "ai";
import { FREE_BLOCK_REASONS, freeBlockMessage, friendlyErrors } from "@/lib/llm/friendly-errors";
import { AnswerRefusedError, freeErrorKind, freeFriendlyErrorMessage } from "@/lib/llm/errors";

// Phase G2: what a player in a shop reads when the free test says no. Plain words, when it comes
// back, the way out (their own key). And when the provider fails, the free test never says "your
// key" nor reveals why: it is just "unavailable now".

const DAY_END = new Date("2026-12-20T03:00:00Z");
const MONTH_END = new Date("2027-01-01T03:00:00Z");
const JARGON = /\b(tokens?|api|cota|quota|workspace|http|rate limit|limite de taxa|429|cookies?|ip|hmac)\b/i;

function apiError(status: number, body = "{}") {
  return new APICallError({ message: "falhou", url: "https://api.anthropic.com/v1/messages", requestBodyValues: {}, statusCode: status, responseBody: body });
}

describe("freeBlockMessage", () => {
  it("cobre todo motivo de bloqueio, em pt-BR e en, com texto diferente entre os idiomas", () => {
    for (const reason of FREE_BLOCK_REASONS) {
      const pt = freeBlockMessage("pt-BR", reason, MONTH_END);
      const en = freeBlockMessage("en", reason, MONTH_END);
      expect(pt.length, reason).toBeGreaterThan(20);
      expect(en, reason).not.toBe(pt);
    }
  });

  it("motivos diários dizem 'amanhã' / 'tomorrow'", () => {
    for (const reason of ["person", "ip", "site_day"] as const) {
      expect(freeBlockMessage("pt-BR", reason, DAY_END), reason).toMatch(/amanhã/);
      expect(freeBlockMessage("en", reason, DAY_END), reason).toMatch(/tomorrow/);
    }
  });

  it("motivos mensais dizem o dia da volta (1º de janeiro), no fuso de São Paulo", () => {
    for (const reason of ["group", "site_month"] as const) {
      expect(freeBlockMessage("pt-BR", reason, MONTH_END), reason).toMatch(/1º de janeiro/);
      expect(freeBlockMessage("en", reason, MONTH_END), reason).toMatch(/January 1\b/);
    }
  });

  it("mostra o dia certo mesmo quando a hora UTC já é do dia seguinte", () => {
    // 2027-02-01 03:00 UTC is 00:00 of Feb 1 in São Paulo, not Jan 31.
    expect(freeBlockMessage("pt-BR", "site_month", new Date("2027-02-01T03:00:00Z"))).toMatch(/1º de fevereiro/);
  });

  it("todo bloqueio com motivo diz que dá para continuar com a própria chave", () => {
    for (const reason of FREE_BLOCK_REASONS) {
      expect(freeBlockMessage("pt-BR", reason, MONTH_END), reason).toMatch(/própria chave/);
      expect(freeBlockMessage("en", reason, MONTH_END), reason).toMatch(/your own (Anthropic )?key/);
    }
  });

  it("IP desconhecido tem mensagem própria, sem data", () => {
    const pt = freeBlockMessage("pt-BR", "ip_unknown", null);
    expect(pt).toMatch(/conexão/);
    expect(pt).not.toMatch(/amanhã|janeiro/);
    expect(freeBlockMessage("en", "ip_unknown", null)).toMatch(/connection/);
  });

  it("sem jargão técnico", () => {
    for (const reason of FREE_BLOCK_REASONS) {
      for (const locale of ["pt-BR", "en"]) {
        expect(freeBlockMessage(locale, reason, MONTH_END), `${locale} ${reason}`).not.toMatch(JARGON);
      }
    }
  });

  it("idioma desconhecido cai no pt-BR", () => {
    expect(freeBlockMessage("fr", "person", DAY_END)).toBe(freeBlockMessage("pt-BR", "person", DAY_END));
    expect(freeBlockMessage(undefined, "person", DAY_END)).toBe(freeBlockMessage("pt-BR", "person", DAY_END));
  });
});

describe("mensagens fixas do grátis", () => {
  it("'indisponível' e 'manual grande demais' existem nos dois idiomas, sem falar de chave", () => {
    for (const locale of ["pt-BR", "en"]) {
      const e = friendlyErrors(locale);
      expect(e.freeUnavailable).toMatch(locale === "en" ? /free test.*unavailable/i : /teste grátis.*indisponível/i);
      expect(e.freeUnavailable).not.toMatch(/chave|key/i);
      expect(e.freeTooLarge.length).toBeGreaterThan(20);
    }
    expect(friendlyErrors("en").freeUnavailable).not.toBe(friendlyErrors("pt-BR").freeUnavailable);
  });
});

describe("erros do provedor no grátis", () => {
  const hidden: [string, unknown][] = [
    ["401 chave recusada", apiError(401)],
    ["402 sem crédito", apiError(402)],
    ["403 sem permissão", apiError(403)],
    ["404 modelo inexistente", apiError(404)],
    ["400 sem saldo (credit balance)", apiError(400, '{"error":{"message":"Your credit balance is too low"}}')],
    [
      "400 limite do workspace",
      apiError(400, '{"type":"error","error":{"type":"invalid_request_error","message":"You have reached your specified workspace API usage limits. You will regain access on 2027-01-01 at 00:00 UTC."}}'),
    ],
    // Real message of 2026-12-23: the limit of the whole account, without the word "workspace".
    ["limite da conta inteira", apiError(400, "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.")],
    ["limite da conta no meio do stream", { type: "error", error: { type: "invalid_request_error", message: "You have reached your specified API usage limits." } }],
    ["limite do workspace depois das tentativas", new RetryError({ message: "x", reason: "maxRetriesExceeded", errors: [apiError(400, "You have reached your specified workspace API usage limits.")] })],
    ["erro no meio do stream (permission_error)", { type: "permission_error" }],
    ["erro no meio do stream (billing_error)", { type: "billing_error" }],
    ["erro no meio do stream (authentication_error)", { type: "authentication_error" }],
    ["limite do workspace no meio do stream", { type: "error", error: { type: "invalid_request_error", message: "You have reached your specified workspace API usage limits." } }],
  ];

  it.each(hidden)("%s → 'o teste grátis está indisponível agora'", (_name, error) => {
    expect(freeErrorKind(error)).toBe("freeUnavailable");
    for (const locale of ["pt-BR", "en"]) {
      const msg = freeFriendlyErrorMessage(error, locale);
      expect(msg).toBe(friendlyErrors(locale).freeUnavailable);
      expect(msg).not.toMatch(/chave|key|saldo|credit|workspace|permiss/i);
    }
  });

  it("sobrecarga, limite de taxa, recusa e erro genérico seguem com o texto de sempre", () => {
    expect(freeFriendlyErrorMessage(apiError(529), "pt-BR")).toBe(friendlyErrors("pt-BR").overloaded);
    expect(freeFriendlyErrorMessage(apiError(503), "en")).toBe(friendlyErrors("en").overloaded);
    expect(freeFriendlyErrorMessage(apiError(429), "pt-BR")).toBe(friendlyErrors("pt-BR").rateLimited);
    expect(freeFriendlyErrorMessage(new AnswerRefusedError(), "en")).toBe(friendlyErrors("en").refused);
    expect(freeFriendlyErrorMessage(apiError(500), "pt-BR")).toBe(friendlyErrors("pt-BR").generic);
    expect(freeFriendlyErrorMessage(new Error("boom"), "pt-BR")).toBe(friendlyErrors("pt-BR").generic);
  });

  it("um 400 qualquer, sem o texto do limite, continua genérico", () => {
    expect(freeErrorKind(apiError(400, '{"error":{"message":"messages: invalid"}}'))).toBe("generic");
  });

  it("para quem usa a própria chave nada muda: o 400 do workspace continua genérico", async () => {
    const { friendlyErrorKind } = await import("@/lib/llm/errors");
    expect(friendlyErrorKind(apiError(400, "You have reached your specified workspace API usage limits."))).toBe("generic");
    expect(friendlyErrorKind(apiError(401))).toBe("keyRejected");
  });
});
