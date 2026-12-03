import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/ui/contrast";

describe("contrastRatio", () => {
  it("preto e branco = 21", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 2);
  });

  it("mesma cor = 1", () => {
    expect(contrastRatio("#69b578", "#69b578")).toBeCloseTo(1, 5);
  });

  it("é simétrica (ordem das cores não importa)", () => {
    expect(contrastRatio("#181d27", "#d0db97")).toBeCloseTo(contrastRatio("#d0db97", "#181d27"), 10);
  });

  it("bate com os valores medidos no DESIGN.md", () => {
    expect(contrastRatio("#d0db97", "#181d27")).toBeCloseTo(11.47, 1); // vanilla / shadow-grey
    expect(contrastRatio("#69b578", "#181d27")).toBeCloseTo(6.82, 1); // emerald / shadow-grey
    expect(contrastRatio("#ffffff", "#3a7d44")).toBeCloseTo(5.0, 1); // branco / fern
    expect(contrastRatio("#69b578", "#254d32")).toBeCloseTo(3.88, 1); // emerald / dark-spruce
  });

  it("usa a linearização sRGB (não a média simples dos canais)", () => {
    // #777777 on white ≈ 4.48 (the famous "almost AA"); a naive formula gets it badly wrong.
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
  });

  it("aceita maiúsculas", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 2);
  });

  it("rejeita cor fora do formato #rrggbb", () => {
    expect(() => contrastRatio("#fff", "#000000")).toThrow(/#rrggbb/);
    expect(() => contrastRatio("verde", "#000000")).toThrow(/#rrggbb/);
  });
});
