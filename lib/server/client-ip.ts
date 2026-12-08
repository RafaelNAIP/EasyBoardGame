/** IPv4 or IPv6 characters only, up to 45 (the longest IPv6 text form). */
const IP_FORMAT = /^[0-9a-fA-F:.]{2,45}$/;

/**
 * The client IP for per-IP limits. On Vercel the platform writes x-forwarded-for itself, so its
 * first entry is the real client; x-real-ip is the fallback. Anything that isn't an IP → null.
 */
export function clientIp(headers: Headers): string | null {
  const candidates = [headers.get("x-forwarded-for")?.split(",")[0], headers.get("x-real-ip")];
  for (const c of candidates) {
    const ip = c?.trim();
    if (ip && IP_FORMAT.test(ip)) return ip;
  }
  return null;
}
