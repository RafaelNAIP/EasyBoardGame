import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The manuals are read from disk at runtime by the /api/chat route.
  // Makes sure the manuais/ folder is bundled on deploy (e.g. Vercel).
  outputFileTracingIncludes: {
    "/api/chat": ["./manuais/**/*"],
    "/": ["./manuais/**/*"],
    "/jogo/[id]": ["./manuais/**/*"],
  },
};

export default nextConfig;
