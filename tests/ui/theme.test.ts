import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio } from "@/lib/ui/contrast";

/** Reads the `--name: #hex;` tokens from app/globals.css's :root block (the theme's source of truth). */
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
  // [text, background, minimum]: 4.5 for normal text; 3 for focus/field borders.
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
    ["destructive", "background", 4.5], // error message as text
    ["primary", "background", 4.5], // links and highlights on the background
    ["accent", "background", 4.5], // citation badge outside the bubble
    ["accent", "card", 4.5], // citation badge inside the assistant's bubble
    ["ring", "background", 3],
    ["input", "background", 3],
    // Text fields (chat question, key and model name) use bg-muted. Inside the key panel
    // (bg-card) their border is primary: input on card is only 1.9.
    ["foreground", "muted", 4.5],
    ["muted-foreground", "muted", 4.5], // placeholder
    ["primary", "card", 3],
  ];

  it.each(pairs)("--%s sobre --%s ≥ %s", (fg, bg, min) => {
    expect(contrastRatio(tok(fg), tok(bg))).toBeGreaterThanOrEqual(min);
  });
});
