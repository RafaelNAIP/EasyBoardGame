/**
 * V5 · game themes. A game may override some of the base theme's color tokens (meta.json
 * "theme"); the mix must pass the same WCAG AA pairs as the base theme, or the game falls back
 * to the base theme (lib/core/catalog.ts). Copies of app/globals.css :root and of the pairs in
 * tests/ui/theme.test.ts, which checks that they stay equal.
 */
import { contrastRatio } from "./contrast";

/** Color tokens a game may override (CSS variable names without the leading "--"). */
export const THEME_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "destructive-foreground",
  "border",
  "input",
  "ring",
] as const;

export type ThemeToken = (typeof THEME_TOKENS)[number];
export type GameTheme = Partial<Record<ThemeToken, string>>;

export const BASE_THEME: Readonly<Record<ThemeToken, string>> = {
  background: "#1c140f",
  foreground: "#f7eedd",
  card: "#4a3426",
  "card-foreground": "#f7eedd",
  popover: "#4a3426",
  "popover-foreground": "#f7eedd",
  primary: "#f2a541",
  "primary-foreground": "#2b1f17",
  secondary: "#5aa2d6",
  "secondary-foreground": "#0c1d2a",
  muted: "#2a1f17",
  "muted-foreground": "#d7c6a8",
  accent: "#ffc857",
  "accent-foreground": "#2b1f17",
  destructive: "#ff8a80",
  "destructive-foreground": "#2b1f17",
  border: "#9c7650",
  input: "#9c7650",
  ring: "#f2a541",
};

/** [text, background, minimum]: 4.5 for text; 3 for focus rings, field and card borders. */
export const CONTRAST_PAIRS: ReadonlyArray<readonly [ThemeToken, ThemeToken, number]> = [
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
  ["destructive", "background", 4.5],
  ["primary", "background", 4.5],
  ["accent", "background", 4.5],
  ["accent", "card", 4.5],
  ["ring", "background", 3],
  ["input", "background", 3],
  ["foreground", "muted", 4.5],
  ["muted-foreground", "muted", 4.5],
  ["primary", "card", 3],
  ["primary", "card", 4.5],
  ["destructive", "card", 4.5],
  ["border", "background", 3],
];

export interface ContrastFailure {
  fg: ThemeToken;
  bg: ThemeToken;
  /** Measured ratio, rounded to two decimals. */
  ratio: number;
  min: number;
}

/** Pairs that fail AA once the game's colors are laid over the base theme (empty = passes). */
export function themeContrastFailures(theme: GameTheme): ContrastFailure[] {
  const colors = { ...BASE_THEME, ...theme };
  return CONTRAST_PAIRS.flatMap(([fg, bg, min]) => {
    const ratio = contrastRatio(colors[fg], colors[bg]);
    return ratio >= min ? [] : [{ fg, bg, ratio: Math.round(ratio * 100) / 100, min }];
  });
}
