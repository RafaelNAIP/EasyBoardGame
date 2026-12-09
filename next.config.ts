import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { staticSecurityHeaders } from "./lib/server/security-headers";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // The manuals are read from disk at runtime by the /api/chat route.
  // Makes sure the manuais/ folder is bundled on deploy (e.g. Vercel).
  outputFileTracingIncludes: {
    "/api/chat": ["./manuais/**/*"],
    "/[locale]": ["./manuais/**/*"],
    "/[locale]/jogo/[id]": ["./manuais/**/*"],
    // Read per request since Phase 8 (the page is no longer generated at build time).
    "/[locale]/tutorial": ["./docs/PROMPT-CLEAN-MD.md", "./docs/PROMPT-CLEAN-MD.en.md"],
  },
  // Phase 8 (A1): fixed security headers on every route. The CSP (per-request nonce) comes from
  // middleware.ts.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: Object.entries(staticSecurityHeaders()).map(([key, value]) => ({ key, value })),
      },
    ];
  },
};

export default withNextIntl(nextConfig);
