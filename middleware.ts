import createMiddleware from "next-intl/middleware";
import { NextRequest } from "next/server";
import { routing } from "./i18n/routing";
import { contentSecurityPolicy, createNonce } from "./lib/server/security-headers";

const handleI18nRouting = createMiddleware(routing);

const CSP_HEADER = "content-security-policy";

/**
 * Redirects to /pt-BR or /en and sends the hreflang `link` header (Phase L), plus a strict CSP
 * with a fresh nonce on every page (Phase 8, A1/D1).
 *
 * The CSP is also set on the REQUEST that next-intl forwards: Next reads the nonce from there and
 * stamps it on its own <script> tags. That is why the pages are rendered per request now.
 */
export default function middleware(request: NextRequest) {
  const csp = contentSecurityPolicy({
    nonce: createNonce(),
    // Literal references: Next only inlines NEXT_PUBLIC_* written out in full (same as the client).
    env: {
      NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
      NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
    },
    dev: process.env.NODE_ENV === "development",
  });

  const headers = new Headers(request.headers);
  headers.set(CSP_HEADER, csp);
  const response = handleI18nRouting(new NextRequest(request, { headers }));
  response.headers.set(CSP_HEADER, csp);
  return response;
}

export const config = {
  // Everything except the API, the invite link (app/convite/[code]/route.ts: a redirect that must
  // not be sent to a /pt-BR/convite/... page, so the code never becomes a page address), Next
  // internals and files with an extension (favicon.ico, images…).
  matcher: "/((?!api|convite/|_next|_vercel|.*\\..*).*)",
};
