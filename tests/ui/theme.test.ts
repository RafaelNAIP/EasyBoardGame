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

// Phase V · V1 direction "B · Mesa de jogo" (docs/DESIGN.md, chosen on 2026-12-09),
// on the "tampo de madeira" background (dark walnut table top, chosen on 2026-12-09).
const PALETTE = {
  tabletop: "#1c140f",
  tabletopLight: "#2a1f17",
  wood: "#4a3426",
  woodLight: "#9c7650",
  cream: "#f7eedd",
  sand: "#d7c6a8",
  orange: "#f2a541",
  blue: "#5aa2d6",
  yellow: "#ffc857",
  ink: "#2b1f17",
  navy: "#0c1d2a",
};

describe("tema base: tokens preenchidos com a paleta (docs/DESIGN.md)", () => {
  it.each([
    ["background", PALETTE.tabletop],
    ["foreground", PALETTE.cream],
    ["card", PALETTE.wood],
    ["card-foreground", PALETTE.cream],
    ["popover", PALETTE.wood],
    ["muted", PALETTE.tabletopLight],
    ["muted-foreground", PALETTE.sand],
    ["primary", PALETTE.orange],
    ["primary-foreground", PALETTE.ink],
    ["secondary", PALETTE.blue],
    ["secondary-foreground", PALETTE.navy],
    ["accent", PALETTE.yellow],
    ["accent-foreground", PALETTE.ink],
    ["ring", PALETTE.orange],
    ["border", PALETTE.woodLight],
    ["input", PALETTE.woodLight],
  ])("--%s = %s", (name, hex) => {
    expect(tok(name)).toBe(hex);
  });
});

describe("tema base: fundamentos da Mesa de jogo", () => {
  const css = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
  const layout = readFileSync(path.resolve(__dirname, "../../app/[locale]/layout.tsx"), "utf8");

  it("fonte Nunito em todo o site (variável carregada pelo layout)", () => {
    expect(css).toMatch(/--font-sans:\s*var\(--font-nunito\)/);
    expect(layout).toMatch(/Nunito\(\{[^}]*variable:\s*"--font-nunito"/);
    expect(layout).not.toMatch(/\bInter\b/);
  });

  it("cantos mais redondos: --radius = 1rem", () => {
    expect(css).toMatch(/--radius:\s*1rem;/);
  });

  it("sombra de peça (borda inferior sólida) disponível como token", () => {
    expect(css).toMatch(/--shadow-piece:\s*0 4px 0 /);
  });

  it("veios de madeira no fundo da página (não mais a trama de feltro)", () => {
    const body = /body\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    expect(body).toMatch(/repeating-linear-gradient\(9\d?deg/);
    expect(body).not.toMatch(/repeating-radial-gradient/);
  });

  it("barra do navegador no celular acompanha o fundo", () => {
    expect(layout).toContain(`themeColor: "${PALETTE.tabletop}"`);
  });
});

// [text, background, minimum]: 4.5 for normal text; 3 for focus/field borders.
const BASE_PAIRS: Array<[string, string, number]> = [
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
  // Phase V: links and highlights inside cards use the primary color as text now.
  ["primary", "card", 4.5],
  ["destructive", "card", 4.5], // error inside the key panel
  ["border", "background", 3], // cards and chips outlined on the felt
];

describe("tema base: contraste WCAG AA", () => {
  it.each(BASE_PAIRS)("--%s sobre --%s ≥ %s", (fg, bg, min) => {
    expect(contrastRatio(tok(fg), tok(bg))).toBeGreaterThanOrEqual(min);
  });
});

// V4: the generated images (icon, share image) cannot read CSS variables, so they take the
// colors from lib/ui/brand-colors.ts. Each one must still be the theme's token.
describe("cores das imagens geradas = tokens do tema", () => {
  it("cada cor de IMAGE_COLORS é o token de mesmo nome em :root", async () => {
    const { IMAGE_COLORS } = await import("@/lib/ui/brand-colors");
    expect(Object.keys(IMAGE_COLORS).sort()).toEqual(
      ["accent", "background", "card", "foreground", "muted", "muted-foreground", "primary"].sort(),
    );
    for (const [name, value] of Object.entries(IMAGE_COLORS)) expect(value, name).toBe(tok(name));
  });
});

// V5: the game themes are checked in lib/core/theme.ts, which keeps its own copy of the base
// theme and of the pairs above. Both must stay equal to the ones checked here.
describe("tema por jogo usa o mesmo tema base e os mesmos pares", () => {
  it("BASE_THEME = cores de :root", async () => {
    const { BASE_THEME } = await import("@/lib/core/theme");
    for (const [name, value] of Object.entries(BASE_THEME)) expect(value, name).toBe(tok(name));
  });

  it("CONTRAST_PAIRS = os pares do teste de contraste do tema base", async () => {
    const { CONTRAST_PAIRS } = await import("@/lib/core/theme");
    expect(CONTRAST_PAIRS).toEqual(BASE_PAIRS);
  });
});
