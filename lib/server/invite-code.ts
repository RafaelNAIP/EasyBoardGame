import { createHash, randomBytes } from "node:crypto";

// No "server-only" import: scripts/convite.ts (run by tsx) uses this too.

const CODE_FORMAT = /^[A-Za-z0-9_-]{32}$/;

/** A new invite code: 24 random bytes (192 bits) as 32 URL-safe characters. Shown once, never stored. */
export function generateInviteCode(): string {
  return randomBytes(24).toString("base64url");
}

/**
 * An invite's id: 16 random bytes. It is what the cookie holds, never the code. Never starts with "-":
 * the owner types it in `npm run convite desligar <id>`, where npm would take it for an option.
 */
export function generateInviteId(): string {
  const id = randomBytes(16).toString("base64url");
  return id.startsWith("-") ? generateInviteId() : id;
}

/** What the database keeps: SHA-256 of the code. The code has 192 random bits, so a plain hash is enough. */
export function hashInviteCode(code: string): string {
  return createHash("sha256").update(code).digest("hex");
}

/** Cheap shape check before touching the database. */
export function isInviteCodeFormat(code: string): boolean {
  return CODE_FORMAT.test(code);
}
