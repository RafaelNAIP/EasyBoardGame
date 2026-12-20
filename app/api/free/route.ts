import { getContainer } from "@/lib/server/container";
import { clientIp } from "@/lib/server/client-ip";
import { readFreeBalance } from "@/lib/server/free-balance";

export const runtime = "nodejs";

/**
 * GET /api/free: the free test's balance for the screen (Phase G3). Read only: it reserves nothing,
 * calls no model and sets no cookie. Never cached: it changes with every question.
 */
export async function GET(req: Request): Promise<Response> {
  const { free } = getContainer();
  const body = await readFreeBalance(
    free,
    { cookie: req.headers.get("cookie"), ip: clientIp(req.headers) },
    new Date(),
  );
  return Response.json(body, { headers: { "Cache-Control": "no-store" } });
}
