import { describe, expect, it } from "vitest";
import { toChatGame } from "@/lib/ui/chat-game";
import type { GameMeta } from "@/lib/core/types";

// The game page sends the chat only what it shows; V5 adds the game's theme.
describe("toChatGame", () => {
  const full: GameMeta = {
    id: "azul",
    name: "Azul",
    manualVersion: "1ª ed.",
    language: "pt-BR",
    description: "Azulejos",
    minPlayers: 2,
    maxPlayers: 4,
    playTimeMinutes: 45,
    coverImage: "x.png",
    coverColors: ["#3f7d5a"],
    publisher: "Plan B",
    license: "local",
    theme: { primary: "#f2a541", card: "#1a3d2b" },
  };

  it("leva id, nome, versão, editora, licença, cores da capa e o tema", () => {
    expect(toChatGame(full)).toEqual({
      id: "azul",
      name: "Azul",
      manualVersion: "1ª ed.",
      publisher: "Plan B",
      license: "local",
      coverColors: ["#3f7d5a"],
      theme: { primary: "#f2a541", card: "#1a3d2b" },
    });
  });

  it("sem tema nem capa: os campos ficam ausentes", () => {
    const { theme: _t, coverColors: _c, ...rest } = full;
    const chat = toChatGame(rest);
    expect(chat.theme).toBeUndefined();
    expect(chat.coverColors).toBeUndefined();
  });
});
