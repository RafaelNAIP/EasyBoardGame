import type { GameMeta } from "@/lib/core/types";

/** What the chat shows of a game: only this goes down to the client (the page is a server one). */
export type ChatGame = Pick<GameMeta, "id" | "name" | "manualVersion" | "publisher" | "license" | "coverColors" | "theme">;

export function toChatGame(game: GameMeta): ChatGame {
  const { id, name, manualVersion, publisher, license, coverColors, theme } = game;
  return { id, name, manualVersion, publisher, license, coverColors, theme };
}
