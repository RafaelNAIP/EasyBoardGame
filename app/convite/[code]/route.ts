import { getContainer } from "@/lib/server/container";
import { openInviteLink } from "@/lib/server/invite-link";

export const runtime = "nodejs";

/**
 * GET /convite/<code>: the link printed on a shop's QR code (Phase G4). It lives outside [locale]
 * (and outside the i18n middleware, see middleware.ts) so the code is never part of a page address: the
 * answer is a redirect to the catalog, which is what the browser, its history and PostHog see.
 */
export async function GET(req: Request, ctx: { params: Promise<{ code: string }> }): Promise<Response> {
  const { code } = await ctx.params;
  return openInviteLink(code, req.headers, getContainer().free, new Date(), { secure: process.env.NODE_ENV === "production" });
}
