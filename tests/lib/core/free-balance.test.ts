import { describe, expect, it } from "vitest";
import { FREE_LIMITS, freeBalance, planFreeTier, saoPauloDay, saoPauloMonth, type FreeAsker, type FreeCounter } from "@/lib/core/free-tier";

// Phase G3: the read-only balance, from the same counters the reservation uses (no second set of limits).

const NOW = new Date("2026-12-19T15:00:00Z"); // 12:00 in São Paulo
const open: FreeAsker = { personId: "pessoa-1", ip: "203.0.113.7", invite: null };
const invited: FreeAsker = {
  personId: "pessoa-1",
  ip: "203.0.113.7",
  invite: { id: "inv-1", enabled: true, expiresAt: new Date("2027-01-10T00:00:00Z") },
};

function counters(asker: FreeAsker): FreeCounter[] {
  const plan = planFreeTier(asker, NOW, 1);
  if (!plan.ok) throw new Error(plan.reason);
  return plan.counters;
}

/** Use of each counter, zero except the ones named by reason. */
function usedWith(list: FreeCounter[], by: Partial<Record<FreeCounter["reason"], number>>): number[] {
  return list.map((c) => by[c.reason] ?? 0);
}

describe("freeBalance", () => {
  it("nada usado: limite e saldo cheios, sem bloqueio", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, {}))).toEqual({ limit: 5, questionsLeft: 5, blocked: null });
  });

  it("saldo = limite da pessoa menos o que ela usou", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { person: 2 }))).toEqual({ limit: 5, questionsLeft: 3, blocked: null });
    expect(freeBalance(list, usedWith(list, { person: 4 }))).toEqual({ limit: 5, questionsLeft: 1, blocked: null });
  });

  it("pessoa no limite: bloqueia até o fim do dia de São Paulo", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { person: 5 }))).toEqual({
      limit: 5,
      questionsLeft: 0,
      blocked: { reason: "person", resetsAt: saoPauloDay(NOW).endsAt },
    });
  });

  it("uso acima do limite (reserva sem devolução) nunca dá saldo negativo", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { person: 9 })).questionsLeft).toBe(0);
  });

  it("IP no limite: bloqueia, e as fichas da pessoa continuam contadas", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { person: 1, ip: FREE_LIMITS.openIpPerDay }))).toEqual({
      limit: 5,
      questionsLeft: 4,
      blocked: { reason: "ip", resetsAt: saoPauloDay(NOW).endsAt },
    });
  });

  it("uma abaixo do limite do IP ainda libera", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { ip: FREE_LIMITS.openIpPerDay - 1 })).blocked).toBeNull();
  });

  it("grupo aberto sem dinheiro: bloqueia até o fim do mês", () => {
    const list = counters(open);
    const read = freeBalance(list, usedWith(list, { group: FREE_LIMITS.openGroupMonthMicros }));
    expect(read.blocked).toEqual({ reason: "group", resetsAt: saoPauloMonth(NOW).endsAt });
  });

  it("dinheiro: um micro-dólar antes do teto ainda libera; no teto bloqueia", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { site_day: FREE_LIMITS.siteDayMicros - 1 })).blocked).toBeNull();
    expect(freeBalance(list, usedWith(list, { site_day: FREE_LIMITS.siteDayMicros })).blocked).toEqual({
      reason: "site_day",
      resetsAt: saoPauloDay(NOW).endsAt,
    });
  });

  it("teto do site no mês: bloqueia até o fim do mês", () => {
    const list = counters(open);
    expect(freeBalance(list, usedWith(list, { site_month: FREE_LIMITS.siteMonthMicros })).blocked).toEqual({
      reason: "site_month",
      resetsAt: saoPauloMonth(NOW).endsAt,
    });
  });

  it("vários bloqueios: o primeiro na ordem do plano (pessoa antes do IP, IP antes do site)", () => {
    const list = counters(open);
    const all = { person: 5, ip: 20, group: 2_000_000, site_day: 500_000, site_month: 5_000_000 };
    expect(freeBalance(list, usedWith(list, all)).blocked?.reason).toBe("person");
    expect(freeBalance(list, usedWith(list, { ...all, person: 0 })).blocked?.reason).toBe("ip");
    expect(freeBalance(list, usedWith(list, { ...all, person: 0, ip: 0 })).blocked?.reason).toBe("group");
  });

  it("convite: o limite da pessoa é 15 e o saldo do convite bloqueia como 'invite'", () => {
    const list = counters(invited);
    expect(freeBalance(list, usedWith(list, { person: 3 }))).toEqual({ limit: 15, questionsLeft: 12, blocked: null });
    expect(freeBalance(list, usedWith(list, { invite: FREE_LIMITS.inviteMonthMicros })).blocked?.reason).toBe("invite");
  });

  it("uso com tamanho diferente dos contadores → erro (nunca adivinha)", () => {
    const list = counters(open);
    expect(() => freeBalance(list, [0, 0])).toThrow("usage length does not match counters");
  });
});
