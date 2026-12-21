import { describe, expect, it } from "vitest";
import { FREE_LIMITS, planFreeTier, siteMonthPercent, type FreeCounter } from "@/lib/core/free-tier";

// Phase G5: how much of the US$ 5 month cap was used BEFORE this question. The PostHog alerts (50% and
// 80%) read it, so the worst case this question reserves must not count: it is not money spent.

const NOW = new Date("2026-12-21T15:00:00Z");
const WORST = 40_000;

function plan(invite = false): FreeCounter[] {
  const p = planFreeTier(
    { personId: "p", ip: "203.0.113.9", invite: invite ? { id: "i", enabled: true, expiresAt: new Date("2027-01-10T00:00:00Z") } : null },
    NOW,
    WORST,
  );
  if (!p.ok) throw new Error("plano deveria existir");
  return p.counters;
}

/** Use after the reservation: every counter got this question's amount, the site's month started at `before`. */
const usedWith = (counters: FreeCounter[], before: number) => counters.map((c) => (c.reason === "site_month" ? before : 0) + c.amount);

describe("siteMonthPercent", () => {
  it.each([
    [0, 0],
    [2_500_000, 50],
    [4_000_000, 80],
    [2_499_000, 49.9],
    [FREE_LIMITS.siteMonthMicros - WORST, 99.2],
  ])("%i micro-dólares gastos antes desta pergunta → %d%%", (before, pct) => {
    const c = plan();
    expect(siteMonthPercent(c, usedWith(c, before))).toBe(pct);
  });

  it("arredonda para baixo: 49,99% ainda não é 50%", () => {
    const c = plan();
    expect(siteMonthPercent(c, usedWith(c, 2_499_999))).toBe(49.9);
  });

  it("vale também com convite (o teto do site é um só)", () => {
    const c = plan(true);
    expect(siteMonthPercent(c, usedWith(c, 2_500_000))).toBe(50);
  });

  it("não confunde com o teto do dia nem com o do grupo", () => {
    const c = plan();
    const used = c.map((x) => (x.reason === "site_month" ? x.amount : x.limit));
    expect(siteMonthPercent(c, used)).toBe(0);
  });
});
