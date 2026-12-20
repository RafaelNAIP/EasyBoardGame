import { getContainer } from "@/lib/server/container";
import { clientIp } from "@/lib/server/client-ip";
import { readFreeBalance } from "@/lib/server/free-balance";
import { clearInviteCookie } from "@/lib/server/invite-cookie";
import { resolveInvite } from "@/lib/server/invite-session";
import { inviteDisplayName } from "@/lib/core/invite";

export const runtime = "nodejs";

/**
 * GET /api/free: the free test's balance for the screen (Phase G3). Read only: it reserves nothing,
 * calls no model and sets no person cookie. Never cached: it changes with every question.
 *
 * Phase G4: an invite cookie is checked in the database here too. A valid one gives the invite's limits
 * (and the shop's name, only if it agreed); one that no longer works shows the open test's numbers and
 * the cookie is deleted; if the invite cannot be checked the answer is "off", like any database failure.
 */
export async function GET(req: Request): Promise<Response> {
  const { free } = getContainer();
  const headers = new Headers({ "Cache-Control": "no-store" });
  const cookie = req.headers.get("cookie");
  const now = new Date();
  let who: Parameters<typeof readFreeBalance>[1] = { cookie, ip: clientIp(req.headers) };
  if (free) {
    const found = await resolveInvite(free, cookie, now);
    if (found.kind === "error") return Response.json({ enabled: false }, { headers });
    if (found.kind === "gone") headers.append("Set-Cookie", clearInviteCookie({ secure: process.env.NODE_ENV === "production" }));
    if (found.kind === "valid") {
      const name = inviteDisplayName(found.invite);
      who = { ...who, invite: { id: found.invite.id, enabled: true, expiresAt: found.invite.expiresAt }, ...(name ? { inviteName: name } : {}) };
    }
  }
  return Response.json(await readFreeBalance(free, who, now), { headers });
}
