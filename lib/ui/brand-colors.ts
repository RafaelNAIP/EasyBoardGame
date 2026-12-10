/**
 * Theme colors for the generated images (icon, share image), which cannot read CSS variables.
 * Same names and values as the tokens in app/globals.css :root (tests/ui/theme.test.ts checks).
 */
export const IMAGE_COLORS = {
  background: "#1c140f",
  foreground: "#f7eedd",
  card: "#4a3426",
  muted: "#2a1f17",
  "muted-foreground": "#d7c6a8",
  primary: "#f2a541",
  accent: "#ffc857",
} as const;
