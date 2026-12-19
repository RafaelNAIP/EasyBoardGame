import { describe, expect, it } from "vitest";
import {
  FREE_LIMITS,
  decideFreeTier,
  planFreeTier,
  questionsLeft,
  saoPauloDay,
  saoPauloMonth,
  type FreeAsker,
  type FreeCounter,
} from "@/lib/core/free-tier";

// Phase G1: which counters a free question must reserve, and how a store answer becomes a decision.
// Day and month follow America/Sao_Paulo (UTC-3).

const NOW = new Date("2026-12-19T15:00:00Z"); // 12:00 in São Paulo
const WORST = 8100;

const open: FreeAsker = { personId: "pessoa-1", ip: "203.0.113.7", invite: null };
const invited = (over: Partial<NonNullable<FreeAsker["invite"]>> = {}): FreeAsker => ({
  personId: "pessoa-1",
  ip: "203.0.113.7",
  invite: { id: "inv-1", enabled: true, expiresAt: new Date("2027-01-10T00:00:00Z"), ...over },
});

function counters(asker: FreeAsker, now = NOW): FreeCounter[] {
  const plan = planFreeTier(asker, now, WORST);
  if (!plan.ok) throw new Error(`plano bloqueado: ${plan.reason}`);
  return plan.counters;
}

describe("fuso de São Paulo", () => {
  it("o dia vira à meia-noite de São Paulo (03:00 UTC), não à do UTC", () => {
    const before = saoPauloDay(new Date("2026-12-20T02:59:59Z"));
    const after = saoPauloDay(new Date("2026-12-20T03:00:00Z"));
    expect(before).toEqual({ key: "d:2026-12-19", endsAt: new Date("2026-12-20T03:00:00Z") });
    expect(after).toEqual({ key: "d:2026-12-20", endsAt: new Date("2026-12-21T03:00:00Z") });
  });

  it("às 22h de São Paulo ainda é o mesmo dia, mesmo já sendo o dia seguinte em UTC", () => {
    expect(saoPauloDay(new Date("2026-12-20T01:00:00Z")).key).toBe("d:2026-12-19");
  });

  it("o mês vira à meia-noite de São Paulo do dia 1", () => {
    expect(saoPauloMonth(new Date("2026-12-01T02:59:59Z"))).toEqual({
      key: "m:2026-11",
      endsAt: new Date("2026-12-01T03:00:00Z"),
    });
    expect(saoPauloMonth(new Date("2026-12-01T03:00:00Z"))).toEqual({
      key: "m:2026-12",
      endsAt: new Date("2027-01-01T03:00:00Z"),
    });
  });

  it("dezembro termina em janeiro do ano seguinte", () => {
    expect(saoPauloMonth(new Date("2026-12-31T20:00:00Z")).endsAt).toEqual(new Date("2027-01-01T03:00:00Z"));
  });
});

describe("planFreeTier — teste aberto", () => {
  it("reserva pessoa, IP, grupo aberto, site no dia e site no mês, nessa ordem", () => {
    const list = counters(open);
    expect(list.map((c) => c.reason)).toEqual(["person", "ip", "group", "site_day", "site_month"]);
    expect(list.map((c) => [c.scope, c.subject, c.period])).toEqual([
      ["person", "pessoa-1", "d:2026-12-19"],
      ["ip", "203.0.113.7", "d:2026-12-19"],
      ["group", "open", "m:2026-12"],
      ["site", null, "d:2026-12-19"],
      ["site", null, "m:2026-12"],
    ]);
  });

  it("limites: pessoa 5 por dia, IP 20 por dia, grupo US$ 2 e site US$ 0,50 por dia e US$ 5 por mês", () => {
    const list = counters(open);
    expect(list.map((c) => c.limit)).toEqual([5, 20, 2_000_000, 500_000, 5_000_000]);
    expect(FREE_LIMITS).toEqual({
      openPersonPerDay: 5,
      openIpPerDay: 20,
      openGroupMonthMicros: 2_000_000,
      invitePersonPerDay: 15,
      inviteMonthMicros: 1_500_000,
      siteDayMicros: 500_000,
      siteMonthMicros: 5_000_000,
    });
  });

  it("pergunta soma 1 nos contadores de contagem; dinheiro soma o pior caso", () => {
    const list = counters(open);
    expect(list.map((c) => [c.money, c.amount])).toEqual([
      [false, 1],
      [false, 1],
      [true, WORST],
      [true, WORST],
      [true, WORST],
    ]);
  });

  it("cada contador diz quando renova (fim do dia ou do mês em São Paulo)", () => {
    const list = counters(open);
    expect(list.map((c) => c.periodEnd.toISOString())).toEqual([
      "2026-12-20T03:00:00.000Z",
      "2026-12-20T03:00:00.000Z",
      "2027-01-01T03:00:00.000Z",
      "2026-12-20T03:00:00.000Z",
      "2027-01-01T03:00:00.000Z",
    ]);
  });

  it("sem IP conhecido, bloqueia (nunca libera sem contar)", () => {
    expect(planFreeTier({ ...open, ip: null }, NOW, WORST)).toEqual({ ok: false, reason: "ip_unknown" });
  });
});

describe("planFreeTier — convite", () => {
  it("reserva pessoa, convite, site no dia e site no mês; sem contador de IP", () => {
    const list = counters(invited());
    expect(list.map((c) => c.reason)).toEqual(["person", "invite", "site_day", "site_month"]);
    expect(list.map((c) => [c.scope, c.subject])).toEqual([
      ["person", "pessoa-1"],
      ["invite", "inv-1"],
      ["site", null],
      ["site", null],
    ]);
    expect(list.map((c) => c.limit)).toEqual([15, 1_500_000, 500_000, 5_000_000]);
  });

  it("o convite vale mesmo sem IP conhecido", () => {
    expect(planFreeTier({ ...invited(), ip: null }, NOW, WORST).ok).toBe(true);
  });

  it("convite desligado é bloqueio próprio", () => {
    expect(planFreeTier(invited({ enabled: false }), NOW, WORST)).toEqual({ ok: false, reason: "invite_off" });
  });

  it("convite vencido é bloqueio próprio, e vence exatamente no instante da validade", () => {
    const expiresAt = new Date("2026-12-19T15:00:00Z");
    expect(planFreeTier(invited({ expiresAt }), NOW, WORST)).toEqual({ ok: false, reason: "invite_expired" });
    expect(planFreeTier(invited({ expiresAt }), new Date(NOW.getTime() - 1), WORST).ok).toBe(true);
  });

  it("convite desligado e vencido ao mesmo tempo aparece como desligado", () => {
    const expiresAt = new Date("2026-01-01T00:00:00Z");
    expect(planFreeTier(invited({ enabled: false, expiresAt }), NOW, WORST)).toEqual({
      ok: false,
      reason: "invite_off",
    });
  });
});

describe("decideFreeTier", () => {
  it("liberado: diz quantas perguntas restam à pessoa depois desta", () => {
    const list = counters(open);
    const decision = decideFreeTier(list, { ok: true, reservationId: "r1", used: [3, 3, 100, 100, 100] });
    expect(decision).toEqual({ allowed: true, questionsLeft: 2 });
  });

  it("a última pergunta do dia deixa 0 restantes", () => {
    const list = counters(open);
    expect(decideFreeTier(list, { ok: true, reservationId: "r1", used: [5, 1, 1, 1, 1] })).toEqual({
      allowed: true,
      questionsLeft: 0,
    });
  });

  it.each([
    [0, "person", "2026-12-20T03:00:00.000Z"],
    [1, "ip", "2026-12-20T03:00:00.000Z"],
    [2, "group", "2027-01-01T03:00:00.000Z"],
    [3, "site_day", "2026-12-20T03:00:00.000Z"],
    [4, "site_month", "2027-01-01T03:00:00.000Z"],
  ] as const)("bloqueio no contador %i vira o motivo %s, com a data de renovação", (index, reason, resetsAt) => {
    const list = counters(open);
    const decision = decideFreeTier(list, { ok: false, blockedIndex: index });
    expect(decision).toEqual({ allowed: false, reason, resetsAt: new Date(resetsAt) });
  });

  it("no convite, o índice 1 é o saldo do convite", () => {
    const list = counters(invited());
    expect(decideFreeTier(list, { ok: false, blockedIndex: 1 })).toEqual({
      allowed: false,
      reason: "invite",
      resetsAt: new Date("2027-01-01T03:00:00Z"),
    });
  });

  it("índice fora da lista não libera: falha fechado", () => {
    expect(() => decideFreeTier(counters(open), { ok: false, blockedIndex: 9 })).toThrow();
  });
});

describe("questionsLeft", () => {
  it("é o limite da pessoa menos o uso atual, nunca negativo", () => {
    const list = counters(open);
    expect(questionsLeft(list, [2, 0, 0, 0, 0])).toBe(3);
    expect(questionsLeft(list, [5, 0, 0, 0, 0])).toBe(0);
    expect(questionsLeft(list, [9, 0, 0, 0, 0])).toBe(0);
  });

  it("com convite o limite da pessoa é 15", () => {
    expect(questionsLeft(counters(invited()), [4, 0, 0, 0])).toBe(11);
  });
});
