// Relative import: next.config.ts loads this file without the "@/" alias.
import { posthogSettings } from "../analytics/posthog";

// Phase 8 (A1/D1): security headers. Pure functions, used by middleware.ts (CSP, one nonce per
// request) and next.config.ts (fixed headers on every route). No "server-only" import: the
// middleware runs in the edge runtime and next.config.ts is loaded by Node directly.

/** Public PostHog variables, the same ones the browser bundle reads. */
interface PublicAnalyticsEnv {
  NEXT_PUBLIC_POSTHOG_KEY?: string;
  NEXT_PUBLIC_POSTHOG_HOST?: string;
}

interface CspInput {
  /** Fresh per request (createNonce). */
  nonce: string;
  env: PublicAnalyticsEnv;
  /** `next dev`: React needs eval there for its debugging tools. */
  dev: boolean;
}

// Base64 alphabet only: anything else could close the source expression or add a directive.
const NONCE_PATTERN = /^[A-Za-z0-9+/_-]+={0,2}$/;

/**
 * Origin of the PostHog host, only when the public key exists (otherwise the browser sends
 * nothing to PostHog). Same host rule as the client (posthogSettings). An unparsable host is
 * dropped instead of being pasted into the policy.
 */
function analyticsOrigin(env: PublicAnalyticsEnv): string | null {
  const host = posthogSettings(env)?.config.api_host;
  if (!host) return null;
  try {
    return new URL(host).origin;
  } catch {
    return null;
  }
}

/**
 * Strict CSP: scripts only with this request's nonce ('strict-dynamic' lets them load the
 * app's own chunks, posthog-js included). Styles allow 'unsafe-inline' because React and
 * Radix write `style="…"` attributes, which a nonce cannot cover; a style cannot run code.
 * No outside image (D2 also removes images from the answers), no framing (clickjacking on the
 * key panel), and connect-src limited to the site plus PostHog when it is on.
 */
export function contentSecurityPolicy({ nonce, env, dev }: CspInput): string {
  if (!NONCE_PATTERN.test(nonce)) throw new Error("CSP: invalid nonce");
  const analytics = analyticsOrigin(env);
  const directives: [string, string[]][] = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", `'nonce-${nonce}'`, "'strict-dynamic'", ...(dev ? ["'unsafe-eval'"] : [])]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...(analytics ? [analytics] : [])]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'none'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];
  return directives.map(([name, values]) => `${name} ${values.join(" ")}`).join("; ");
}

/** 16 random bytes in base64, a new one for every request. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

/** Headers that never change: applied to every route (pages, API and static files). */
export function staticSecurityHeaders(): Record<string, string> {
  return {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    // Old browsers that ignore frame-ancestors.
    "X-Frame-Options": "DENY",
    // The site uses none of these features.
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  };
}
