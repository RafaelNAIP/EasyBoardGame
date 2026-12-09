import { getFavoritesDeps } from "@/lib/server/container";
import { handleFavorites } from "@/lib/server/favorites-handler";

export const runtime = "nodejs"; // reads manuais/ for the catalog

type Params = { params: Promise<{ gameId: string }> };

/** PUT /api/favoritos/<gameId>: saves a favorite (Phase C4). */
export async function PUT(request: Request, { params }: Params): Promise<Response> {
  return handleFavorites(request, getFavoritesDeps(), (await params).gameId);
}

/** DELETE /api/favoritos/<gameId>: removes a favorite (Phase C4). */
export async function DELETE(request: Request, { params }: Params): Promise<Response> {
  return handleFavorites(request, getFavoritesDeps(), (await params).gameId);
}
