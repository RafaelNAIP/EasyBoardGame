import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GameMetaSchema } from "@/lib/core/schemas";
import { themeContrastFailures } from "@/lib/core/theme";

// V5 · themes chosen by the owner for each game (Decisões, 2026-12-10). The catalog drops a theme
// that fails AA, so this guards against a meta.json edit that would silently turn it off.
const ROOT = path.resolve(process.env.MANUALS_DIR ?? "manuais");
const games = readdirSync(ROOT).filter((d) => statSync(path.join(ROOT, d)).isDirectory());

function readTheme(id: string) {
  const meta = GameMetaSchema.parse(JSON.parse(readFileSync(path.join(ROOT, id, "meta.json"), "utf8")));
  return meta.theme;
}

const CHOSEN: Record<string, Record<string, string>> = {
  // "B · Madeira com verde": the base wood with the manual's green in place of the orange.
  exemplo: { primary: "#7fcf9a", ring: "#7fcf9a", "primary-foreground": "#0f2a1d" },
  // "A · Azul-noite tático": dark blue table and cards with the manual's orange.
  "rainbow-six-siege": {
    background: "#0d1620",
    card: "#1c2b3d",
    popover: "#1c2b3d",
    muted: "#142030",
    primary: "#e8862c",
    ring: "#e8862c",
    border: "#5b7a99",
    input: "#5b7a99",
  },
};

describe("manuais/ · tema por jogo", () => {
  it("o Jogo de Exemplo tem o tema escolhido", () => {
    expect(readTheme("exemplo")).toEqual(CHOSEN.exemplo);
  });

  // The Siege manual is local only (publisher license), so this runs only where it exists.
  it.runIf(existsSync(path.join(ROOT, "rainbow-six-siege", "meta.json")))("o Siege tem o tema escolhido", () => {
    expect(readTheme("rainbow-six-siege")).toEqual(CHOSEN["rainbow-six-siege"]);
  });

  it.each(games)("%s: o tema passa no contraste AA", (id) => {
    expect(themeContrastFailures(readTheme(id) ?? {})).toEqual([]);
  });
});
