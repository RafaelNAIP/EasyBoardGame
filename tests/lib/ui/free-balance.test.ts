import { describe, expect, it } from "vitest";
import { freeAfterAnswer, freeAfterBlock, freeCardKind, freeQuestionsLeftOf } from "@/lib/ui/free-balance";
import type { FreeBalance } from "@/lib/core/api";

// Phase G3: how the counter on the screen follows the answers and the blocks.

const on = (questionsLeft: number, extra: Record<string, unknown> = {}): FreeBalance => ({ enabled: true, limit: 5, questionsLeft, ...extra }) as FreeBalance;

describe("freeQuestionsLeftOf", () => {
  it("lê o metadado free.questionsLeft da resposta", () => {
    expect(freeQuestionsLeftOf({ free: { questionsLeft: 3 } })).toBe(3);
    expect(freeQuestionsLeftOf({ free: { questionsLeft: 0 } })).toBe(0);
  });

  it.each([undefined, null, "x", {}, { free: null }, { free: {} }, { free: { questionsLeft: "3" } }, { free: { questionsLeft: -1 } }, { free: { questionsLeft: 1.5 } }])(
    "metadado ausente ou estranho (%j) → undefined",
    (meta) => {
      expect(freeQuestionsLeftOf(meta)).toBeUndefined();
    },
  );
});

describe("freeAfterAnswer", () => {
  it("atualiza o saldo e limpa um bloqueio antigo", () => {
    expect(freeAfterAnswer(on(4), 3)).toEqual(on(3));
  });

  it("saldo zero vira o bloqueio da pessoa na hora, antes de a próxima pergunta falhar", () => {
    expect(freeAfterAnswer(on(1), 0)).toEqual(on(0, { code: "free_person_limit" }));
  });

  it("nunca passa do limite", () => {
    expect(freeAfterAnswer(on(4), 99)).toEqual(on(5));
  });

  it("sem metadado, ou com o grátis desligado ou ainda carregando, nada muda", () => {
    expect(freeAfterAnswer(on(4), undefined)).toEqual(on(4));
    expect(freeAfterAnswer({ enabled: false }, 3)).toEqual({ enabled: false });
    expect(freeAfterAnswer("loading", 3)).toBe("loading");
  });
});

describe("freeAfterBlock", () => {
  it("limite da pessoa: zera as fichas e guarda o código", () => {
    expect(freeAfterBlock(on(3), { code: "free_person_limit", resetsAt: "2026-12-20T03:00:00.000Z" })).toEqual(
      on(0, { code: "free_person_limit", resetsAt: "2026-12-20T03:00:00.000Z" }),
    );
  });

  it("limite de IP ou do site: as fichas da pessoa ficam, o código muda", () => {
    expect(freeAfterBlock(on(3), { code: "free_ip_limit" })).toEqual(on(3, { code: "free_ip_limit" }));
  });

  it("desligado ou carregando: nada muda", () => {
    expect(freeAfterBlock({ enabled: false }, { code: "free_ip_limit" })).toEqual({ enabled: false });
    expect(freeAfterBlock("loading", { code: "free_ip_limit" })).toBe("loading");
  });
});

describe("freeCardKind", () => {
  it.each([
    ["free_person_limit", "person"],
    ["free_ip_limit", "ip"],
    ["free_group_limit", "group"],
    ["free_site_day_limit", "siteDay"],
    ["free_site_month_limit", "siteMonth"],
    ["free_ip_unknown", "ipUnknown"],
    ["free_invite_unavailable", "invite"],
  ] as const)("%s → cartão %s", (code, kind) => {
    expect(freeCardKind(code)).toBe(kind);
  });
});
