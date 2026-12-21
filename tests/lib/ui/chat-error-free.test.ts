import { describe, expect, it } from "vitest";
import { FREE_BLOCK_CODES } from "@/lib/core/api";
import { chatErrorKind, chatErrorMessage, chatErrorOffersKey, freeBlockOf, freeCodeOf } from "@/lib/ui/chat-error";
import { FRIENDLY_ERRORS, freeBlockMessage, friendlyErrors } from "@/lib/llm/friendly-errors";

// Phase G3: the 429/422/503 of the free test reach useChat as the raw JSON body in the error's message.

const RESETS = "2026-12-20T03:00:00.000Z";
const http = (body: Record<string, unknown>) => new Error(JSON.stringify(body));
const blockBody = (code: string, reason: Parameters<typeof freeBlockMessage>[1], resetsAt: string | null = RESETS) => ({
  code,
  error: freeBlockMessage("pt-BR", reason, resetsAt ? new Date(resetsAt) : null),
  ...(resetsAt ? { resetsAt } : {}),
});

describe("freeBlockOf", () => {
  it.each([
    ["free_person_limit", "person"],
    ["free_ip_limit", "ip"],
    ["free_group_limit", "group"],
    ["free_site_day_limit", "site_day"],
    ["free_site_month_limit", "site_month"],
  ] as const)("429 %s → bloqueio com o código e quando volta", (code, reason) => {
    expect(freeBlockOf(http(blockBody(code, reason)))).toEqual({ code, resetsAt: RESETS });
  });

  it("IP desconhecido e convite indisponível no POST não são o cartão: são aviso com o atalho da chave", () => {
    expect(freeBlockOf(http(blockBody("free_ip_unknown", "ip_unknown", null)))).toBeUndefined();
    expect(freeBlockOf(http(blockBody("free_invite_unavailable", "invite_off", null)))).toBeUndefined();
  });

  it("data que não é data → ignorada, o bloqueio fica", () => {
    expect(freeBlockOf(http({ ...blockBody("free_person_limit", "person"), resetsAt: "ontem" }))).toEqual({ code: "free_person_limit" });
  });

  it("erros que não são limite do grátis → undefined", () => {
    expect(freeBlockOf(http({ code: "free_unavailable", error: FRIENDLY_ERRORS.freeUnavailable }))).toBeUndefined();
    expect(freeBlockOf(http({ code: "free_input_too_large", error: FRIENDLY_ERRORS.freeTooLarge }))).toBeUndefined();
    expect(freeBlockOf(http({ code: "too_many_questions", error: FRIENDLY_ERRORS.tooManyQuestions }))).toBeUndefined();
    expect(freeBlockOf(new Error(FRIENDLY_ERRORS.overloaded))).toBeUndefined();
    expect(freeBlockOf(new TypeError("Failed to fetch"))).toBeUndefined();
    expect(freeBlockOf(undefined)).toBeUndefined();
  });
});

describe("chatErrorMessage · teste grátis", () => {
  it("bloqueio de IP desconhecido mostra o texto que o servidor mandou (com a data já pronta)", () => {
    const body = blockBody("free_ip_unknown", "ip_unknown", null);
    expect(chatErrorMessage(http(body))).toBe(body.error);
  });

  it("convite indisponível mostra o texto do servidor", () => {
    const body = blockBody("free_invite_unavailable", "invite_expired", null);
    expect(chatErrorMessage(http(body))).toBe(body.error);
  });

  it("422 de entrada grande usa o aviso de sempre", () => {
    expect(chatErrorMessage(http({ code: "free_input_too_large", error: friendlyErrors("pt-BR").freeTooLarge }))).toBe(FRIENDLY_ERRORS.freeTooLarge);
  });

  it("texto fora do padrão com código do grátis desconhecido → genérica", () => {
    expect(chatErrorMessage(http({ code: "free_qualquer", error: "sk-ant-vazou" }))).toBe(FRIENDLY_ERRORS.generic);
    expect(chatErrorMessage(http({ code: "missing_key", error: "Você já usou as perguntas" }))).toBe(FRIENDLY_ERRORS.generic);
  });

  it("o código do bloqueio com texto que não é string → genérica", () => {
    expect(chatErrorMessage(http({ code: "free_ip_unknown", error: 42 }))).toBe(FRIENDLY_ERRORS.generic);
  });
});

describe("chatErrorOffersKey", () => {
  it.each([
    ["free_ip_unknown", blockBody("free_ip_unknown", "ip_unknown", null)],
    ["free_invite_unavailable", blockBody("free_invite_unavailable", "invite_off", null)],
    ["free_unavailable", { code: "free_unavailable", error: FRIENDLY_ERRORS.freeUnavailable }],
    ["free_input_too_large", { code: "free_input_too_large", error: FRIENDLY_ERRORS.freeTooLarge }],
  ])("%s oferece a chave própria", (_code, body) => {
    expect(chatErrorOffersKey(http(body))).toBe(true);
  });

  it("503 que chega dentro do stream (mensagem amigável) também oferece", () => {
    expect(chatErrorOffersKey(new Error(FRIENDLY_ERRORS.freeUnavailable))).toBe(true);
    expect(chatErrorOffersKey(new Error(FRIENDLY_ERRORS.freeTooLarge))).toBe(true);
  });

  it("erro de chave de sempre continua oferecendo; erro comum não", () => {
    expect(chatErrorOffersKey(new Error(FRIENDLY_ERRORS.keyRejected))).toBe(true);
    expect(chatErrorOffersKey(new Error(FRIENDLY_ERRORS.overloaded))).toBe(false);
    expect(chatErrorOffersKey(new TypeError("Failed to fetch"))).toBe(false);
    expect(chatErrorOffersKey(undefined)).toBe(false);
  });

  it("limite do dia não é erro com atalho: é o cartão", () => {
    expect(chatErrorOffersKey(http(blockBody("free_person_limit", "person")))).toBe(false);
  });
});

describe("chatErrorKind · teste grátis", () => {
  it("503 e 422 viram o tipo do aviso; o resto, genérico", () => {
    expect(chatErrorKind(http({ code: "free_unavailable", error: FRIENDLY_ERRORS.freeUnavailable }))).toBe("freeUnavailable");
    expect(chatErrorKind(http(blockBody("free_person_limit", "person")))).toBe("generic");
  });
});

// Phase G5: the analytics need to tell a block of the free test from a real error. Only the code leaves.
describe("freeCodeOf", () => {
  const withBody = (b: unknown) => new Error(JSON.stringify(b));
  it.each(FREE_BLOCK_CODES)("%s → o próprio código", (code) => {
    expect(freeCodeOf(withBody({ code, error: "texto" }))).toBe(code);
  });
  it.each([
    ["erro comum", new Error("boom")],
    ["código de outra coisa", withBody({ code: "game_not_found", error: "x" })],
    ["código que não é texto", withBody({ code: 5 })],
    ["não é um erro", null],
  ])("%s → undefined", (_n, err) => {
    expect(freeCodeOf(err)).toBeUndefined();
  });
});
