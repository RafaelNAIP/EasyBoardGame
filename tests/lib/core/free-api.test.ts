import { describe, expect, it } from "vitest";
import { FREE_BALANCE_PATH, FREE_BLOCK_CODES, parseFreeBalance } from "@/lib/core/api";
import { BLOCK_CODES } from "@/lib/server/free-chat";

// Phase G3: what the screen accepts from GET /api/free. Anything odd means "the free test is off".

describe("parseFreeBalance", () => {
  it("caminho da rota", () => {
    expect(FREE_BALANCE_PATH).toBe("/api/free");
  });

  it("desligado", () => {
    expect(parseFreeBalance({ enabled: false })).toEqual({ enabled: false });
  });

  it("ligado e livre", () => {
    expect(parseFreeBalance({ enabled: true, limit: 5, questionsLeft: 3 })).toEqual({ enabled: true, limit: 5, questionsLeft: 3 });
  });

  it("ligado e bloqueado, com data de volta", () => {
    expect(
      parseFreeBalance({ enabled: true, limit: 5, questionsLeft: 0, code: "free_person_limit", resetsAt: "2026-12-20T03:00:00.000Z" }),
    ).toEqual({ enabled: true, limit: 5, questionsLeft: 0, code: "free_person_limit", resetsAt: "2026-12-20T03:00:00.000Z" });
  });

  it("bloqueio sem data (IP desconhecido)", () => {
    expect(parseFreeBalance({ enabled: true, limit: 5, questionsLeft: 5, code: "free_ip_unknown" })).toEqual({
      enabled: true,
      limit: 5,
      questionsLeft: 5,
      code: "free_ip_unknown",
    });
  });

  it("saldo acima do limite é cortado no limite", () => {
    expect(parseFreeBalance({ enabled: true, limit: 5, questionsLeft: 9 })).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
  });

  it.each([
    ["null", null],
    ["texto", "ligado"],
    ["lista", []],
    ["enabled como texto", { enabled: "true", limit: 5, questionsLeft: 3 }],
    ["sem limite", { enabled: true, questionsLeft: 3 }],
    ["limite zero", { enabled: true, limit: 0, questionsLeft: 0 }],
    ["limite fracionado", { enabled: true, limit: 2.5, questionsLeft: 1 }],
    ["saldo negativo", { enabled: true, limit: 5, questionsLeft: -1 }],
    ["saldo em texto", { enabled: true, limit: 5, questionsLeft: "3" }],
    ["código desconhecido", { enabled: true, limit: 5, questionsLeft: 0, code: "free_qualquer" }],
    ["data inválida", { enabled: true, limit: 5, questionsLeft: 0, code: "free_person_limit", resetsAt: "ontem" }],
  ])("formato estranho (%s) → desligado", (_name, raw) => {
    expect(parseFreeBalance(raw)).toEqual({ enabled: false });
  });
});

describe("códigos de bloqueio", () => {
  it("todo código que o POST devolve pela contagem é conhecido pela tela", () => {
    for (const code of Object.values(BLOCK_CODES)) expect(FREE_BLOCK_CODES).toContain(code);
  });
});
