import { getContainer } from "@/lib/server/container";
import { handleGames } from "@/lib/server/games-handler";

export const runtime = "nodejs"; // needs node:fs to read manuais/

/** GET /api/jogos: the catalog for the Android app (Phase D). Logic in `handleGames`. */
export async function GET(): Promise<Response> {
  return handleGames(getContainer().store);
}
