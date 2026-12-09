import { getFavoritesDeps } from "@/lib/server/container";
import { handleFavorites } from "@/lib/server/favorites-handler";

export const runtime = "nodejs"; // reads manuais/ for the catalog

/** GET /api/favoritos: the signed-in user's favorites (Phase C4). Logic in `handleFavorites`. */
export async function GET(request: Request): Promise<Response> {
  return handleFavorites(request, getFavoritesDeps());
}
