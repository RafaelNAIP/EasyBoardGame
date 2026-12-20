import { describe, expect, it } from "vitest";
import { freeAfterAnswer, freeAfterBlock, freeAfterRefusedRead, freeCardKind, freeIsStale, freeQuestionsLeftOf } from "@/lib/ui/free-balance";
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

describe("freeAfterRefusedRead", () => {
  const blocked = on(3, { code: "free_site_day_limit", resetsAt: "2026-12-21T03:00:00.000Z" });

  it("a releitura sem bloqueio, ou desligada, não apaga o bloqueio que o POST acabou de dar", () => {
    expect(freeAfterRefusedRead(blocked, on(3))).toEqual(blocked);
    expect(freeAfterRefusedRead(blocked, { enabled: false })).toEqual(blocked);
  });

  it("a releitura com bloqueio vale, e sem bloqueio na tela vale sempre a releitura", () => {
    const month = on(3, { code: "free_site_month_limit" });
    expect(freeAfterRefusedRead(blocked, month)).toEqual(month);
    expect(freeAfterRefusedRead(on(3), on(4))).toEqual(on(4));
    expect(freeAfterRefusedRead("loading", on(4))).toEqual(on(4));
  });
});

describe("freeIsStale", () => {
  const now = new Date("2026-12-21T03:00:00.000Z");

  it.each<[string, Parameters<typeof freeIsStale>[0], boolean]>([
    ["ainda lendo", "loading", false],
    ["grátis desligado", { enabled: false }, false],
    ["sem bloqueio", on(2), true],
    ["bloqueio sem data", on(0, { code: "free_person_limit" }), true],
    ["bloqueio que venceu agora", on(0, { code: "free_person_limit", resetsAt: "2026-12-21T03:00:00.000Z" }), true],
    ["bloqueio que ainda vale", on(0, { code: "free_person_limit", resetsAt: "2026-12-21T03:00:00.001Z" }), false],
  ])("%s", (_name, state, stale) => {
    expect(freeIsStale(state, now)).toBe(stale);
  });
});
