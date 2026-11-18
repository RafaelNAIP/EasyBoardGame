import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/ui/contrast";

/** Lê os tokens `--nome: #hex;` do bloco :root de app/globals.css (a fonte de verdade do tema). */
function rootTokens(): Record<string, string> {
  const css = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
  const root = /:root\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  const tokens: Record<string, string> = {};
  for (const m of root.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[m[1]!] = m[2]!.toLowerCase();
  }
  return tokens;
}

const T = rootTokens();
const tok = (name: string) => {
  const v = T[name];
  if (!v) throw new Error(`token --${name} ausente ou fora do formato #rrggbb em :root`);
  return v;
};

const PALETTE = {
  vanilla: "#d0db97",
  emerald: "#69b578",
  fern: "#3a7d44",
  spruce: "#254d32",
  grey: "#181d27",
};

describe("tema base: tokens preenchidos com a paleta (docs/DESIGN.md)", () => {
  it.each([
    ["background", PALETTE.grey],
    ["card", PALETTE.spruce],
    ["popover", PALETTE.spruce],
    ["primary", PALETTE.emerald],
    ["primary-foreground", PALETTE.grey],
    ["secondary", PALETTE.fern],
    ["secondary-foreground", "#ffffff"],
    ["accent", PALETTE.vanilla],
    ["accent-foreground", PALETTE.grey],
    ["ring", PALETTE.emerald],
    ["border", PALETTE.fern],
    ["input", PALETTE.fern],
  ])("--%s = %s", (name, hex) => {
    expect(tok(name)).toBe(hex);
  });
});

describe("tema base: contraste WCAG AA", () => {
  // [texto, fundo, mínimo]: 4,5 para texto normal; 3 para foco/bordas de campo.
  const pairs: Array<[string, string, number]> = [
    ["foreground", "background", 4.5],
    ["foreground", "card", 4.5],
    ["card-foreground", "card", 4.5],
    ["popover-foreground", "popover", 4.5],
    ["muted-foreground", "background", 4.5],
    ["muted-foreground", "card", 4.5],
    ["primary-foreground", "primary", 4.5],
    ["secondary-foreground", "secondary", 4.5],
    ["accent-foreground", "accent", 4.5],
    ["destructive-foreground", "destructive", 4.5],
    ["destructive", "background", 4.5], // mensagem de erro como texto
    ["primary", "background", 4.5], // links e destaques sobre o fundo
    ["accent", "background", 4.5], // selo de citação fora do balão
    ["accent", "card", 4.5], // selo de citação dentro do balão do assistente
    ["ring", "background", 3],
    ["input", "background", 3],
  ];

  it.each(pairs)("--%s sobre --%s ≥ %s", (fg, bg, min) => {
    expect(contrastRatio(tok(fg), tok(bg))).toBeGreaterThanOrEqual(min);
  });
});
