import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Os manuais são lidos do disco em runtime pela rota /api/chat.
  // Garante que a pasta manuais/ seja empacotada no deploy (ex.: Vercel).
  outputFileTracingIncludes: {
    "/api/chat": ["./manuais/**/*"],
    "/": ["./manuais/**/*"],
    "/jogo/[id]": ["./manuais/**/*"],
  },
};

export default nextConfig;
