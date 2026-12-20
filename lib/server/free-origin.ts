/**
 * Is this POST from one of our own pages? A browser always sends Origin on a cross-origin fetch and
 * a page of another site cannot forge it, so Origin must have the same host as the request. No Origin
 * (the Android app, curl) or a different one: the free test does not serve it.
 */
export function isSameSiteRequest(headers: Headers, requestUrl: string): boolean {
  const raw = headers.get("origin");
  if (!raw) return false;
  let origin: URL;
  try {
    origin = new URL(raw);
  } catch {
    return false;
  }
  if (origin.protocol !== "https:" && origin.protocol !== "http:") return false;
  let host = headers.get("host")?.trim();
  if (!host) {
    try {
      host = new URL(requestUrl).host;
    } catch {
      return false;
    }
  }
  return origin.host === host.toLowerCase();
}
