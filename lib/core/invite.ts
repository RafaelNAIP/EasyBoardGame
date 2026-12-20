/** Pure rules of an invite (Phase G4): a shop or community link with its own monthly balance. */

export const DEFAULT_INVITE_DAYS = 30;

/** The invite cookie never lives longer than this (same as the person's cookie), nor past the invite. */
const MAX_COOKIE_SECONDS = 35 * 24 * 60 * 60;

export interface Invite {
  id: string;
  /** The shop or community name, as the owner typed it. */
  groupName: string;
  /** The shop agreed to have its name shown on the screen. */
  showName: boolean;
  expiresAt: Date;
  enabled: boolean;
  createdAt: Date;
}

export type InviteStatus = "ok" | "off" | "expired";

/** Turned off wins over expired: the owner's switch is what the person should see. */
export function inviteStatus(invite: Pick<Invite, "enabled" | "expiresAt">, now: Date): InviteStatus {
  if (!invite.enabled) return "off";
  return now.getTime() >= invite.expiresAt.getTime() ? "expired" : "ok";
}

/** Whole seconds the cookie may live: 35 days at most, rounded down so it never outlives the invite. 0 = no cookie. */
export function inviteCookieMaxAgeSeconds(expiresAt: Date, now: Date): number {
  const left = Math.floor((expiresAt.getTime() - now.getTime()) / 1000);
  return Math.max(0, Math.min(left, MAX_COOKIE_SECONDS));
}

/** The name for the screen's band: only when the shop allowed it, and never blank. */
export function inviteDisplayName(invite: Pick<Invite, "groupName" | "showName">): string | undefined {
  if (!invite.showName) return undefined;
  const name = invite.groupName.trim();
  return name === "" ? undefined : name;
}
