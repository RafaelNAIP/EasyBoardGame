import { describe, expect, it } from "vitest";
import { themeStyle } from "@/lib/ui/theme-style";

// V5: the game's colors become CSS variables on the chat container, overriding the base theme
// only there. Components keep using bg-primary, text-accent…: nothing in them changes.
describe("themeStyle", () => {
  it("cada token vira a variável CSS de mesmo nome", () => {
    expect(themeStyle({ primary: "#123456", "muted-foreground": "#abcdef" })).toEqual({
      "--primary": "#123456",
      "--muted-foreground": "#abcdef",
    });
  });

  it("sem tema: nenhum estilo", () => {
    expect(themeStyle(undefined)).toBeUndefined();
    expect(themeStyle({})).toBeUndefined();
  });
});
