import { describe, expect, it } from "vitest";
import { BASE_THEME, CONTRAST_PAIRS, themeContrastFailures } from "@/lib/core/theme";

// V5: a game may bring its own colors (meta.json "theme"), on top of the base theme. The mix
// (base + the game's colors) must pass the same WCAG AA pairs as the base theme.
describe("themeContrastFailures", () => {
  it("tema base sozinho: passa em todos os pares", () => {
    expect(themeContrastFailures({})).toEqual([]);
  });

  it("cores do jogo que passam: nenhuma falha", () => {
    // Deep green table and a lighter green card, cream text stays readable.
    expect(themeContrastFailures({ background: "#0f2a1d", card: "#1a3d2b", muted: "#16382a" })).toEqual([]);
  });

  it("no limite: 4,55 sobre o card ainda passa (o mínimo é ≥ 4,5, sem folga)", () => {
    expect(themeContrastFailures({ primary: "#e09040", ring: "#e09040" })).toEqual([]);
  });

  it("aponta cada par que não passa, com a razão medida", () => {
    // Dark orange: hard to read on the dark wood card and under the dark ink text.
    const failures = themeContrastFailures({ primary: "#8a4b0f" });
    expect(failures.map((f) => `${f.fg} sobre ${f.bg} ≥ ${f.min}`)).toEqual([
      "primary-foreground sobre primary ≥ 4.5",
      "primary sobre background ≥ 4.5",
      "primary sobre card ≥ 3",
      "primary sobre card ≥ 4.5",
    ]);
    expect(failures[0]!.ratio).toBe(2.36);
    for (const f of failures) expect(f.ratio).toBeLessThan(f.min);
  });

  it("confere a mistura: trocar só o fundo também derruba o texto de sempre", () => {
    const failures = themeContrastFailures({ background: "#f7eedd" });
    expect(failures.map((f) => `${f.fg} sobre ${f.bg}`)).toContain("foreground sobre background");
  });

  it("a razão vem arredondada para duas casas", () => {
    const [first] = themeContrastFailures({ background: "#f7eedd" });
    expect(first!.ratio).toBe(Math.round(first!.ratio * 100) / 100);
  });
});

describe("BASE_THEME e CONTRAST_PAIRS", () => {
  it("todo par usa tokens do tema", () => {
    for (const [fg, bg] of CONTRAST_PAIRS) {
      expect(BASE_THEME).toHaveProperty(fg);
      expect(BASE_THEME).toHaveProperty(bg);
    }
  });
});
