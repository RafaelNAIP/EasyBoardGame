import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

const nextConfig: NextConfig = {
  // The manuals are read from disk at runtime by the /api/chat route.
  // Makes sure the manuais/ folder is bundled on deploy (e.g. Vercel).
  outputFileTracingIncludes: {
    "/api/chat": ["./manuais/**/*"],
    "/[locale]": ["./manuais/**/*"],
    "/[locale]/jogo/[id]": ["./manuais/**/*"],
  },
};

export default withNextIntl(nextConfig);
