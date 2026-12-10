import type { CSSProperties } from "react";
import type { GameTheme } from "@/lib/core/theme";

/**
 * V5: the game's colors as CSS variables (`--primary: #…`) for the chat container's style.
 * The tokens' utilities (bg-primary…) read these variables, so the theme applies only inside.
 * Values are #rrggbb already (meta.json schema), so nothing else reaches the style.
 */
export function themeStyle(theme: GameTheme | undefined): CSSProperties | undefined {
  const entries = Object.entries(theme ?? {});
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries.map(([token, value]) => [`--${token}`, value])) as CSSProperties;
}
