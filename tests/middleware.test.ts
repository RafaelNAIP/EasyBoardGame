import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import middleware, { config } from "@/middleware";
import nextConfig from "@/next.config";
import { staticSecurityHeaders } from "@/lib/server/security-headers";

// Phase 8 (A1/D1): the middleware composes next-intl with a per-request CSP nonce. Next only stamps
// the nonce on its own <script> tags when the CSP also travels on the REQUEST headers (Next reads
// it from there), so both the response and the forwarded request must carry the same policy.

function run(path: string) {
  return middleware(new NextRequest(`http://localhost${path}`, { headers: { "accept-language": "en" } }));
}

function nonceOf(csp: string | null): string | undefined {
  return csp?.match(/'nonce-([^']+)'/)?.[1];
}

describe("middleware · CSP com nonce", () => {
  it("página com idioma: CSP na resposta e a mesma CSP repassada ao Next na requisição", () => {
    const res = run("/pt-BR/jogo/exemplo");
    const csp = res.headers.get("content-security-policy");
    expect(nonceOf(csp)).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(csp).toContain("'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(res.headers.get("x-middleware-request-content-security-policy")).toBe(csp);
    expect(res.headers.get("x-middleware-override-headers")?.split(",")).toContain("content-security-policy");
  });

  it("nonce novo a cada requisição", () => {
    const a = nonceOf(run("/pt-BR").headers.get("content-security-policy"));
    const b = nonceOf(run("/pt-BR").headers.get("content-security-policy"));
    expect(a).toBeTypeOf("string");
    expect(a).not.toBe(b);
  });

  it("next-intl continua funcionando: idioma repassado e redirecionamento da raiz", () => {
    const en = run("/en");
    expect(en.headers.get("x-middleware-request-x-next-intl-locale")).toBe("en");

    const root = run("/");
    expect(root.status).toBe(307);
    expect(new URL(root.headers.get("location")!).pathname).toBe("/en");
    expect(nonceOf(root.headers.get("content-security-policy"))).toBeTypeOf("string");
  });
});

describe("next.config · cabeçalhos fixos em todas as rotas", () => {
  it("aplica staticSecurityHeaders a /:path* (páginas, API e arquivos)", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toEqual([
      {
        source: "/:path*",
        headers: Object.entries(staticSecurityHeaders()).map(([key, value]) => ({ key, value })),
      },
    ]);
    expect(rules[0]!.headers).toHaveLength(4);
  });
});

describe("middleware · link do convite (G4)", () => {
  // The code must never become part of a PAGE address: /convite/<code> has its own route handler that
  // redirects to the catalog, so the i18n middleware must leave it alone (it would send it to /pt-BR/convite/...).
  const matcher = new RegExp(`^${nextMatcher()}$`);

  function nextMatcher(): string {
    return (config as { matcher: string }).matcher;
  }

  it("/convite/<código> fica fora do middleware; páginas, a raiz e a API continuam como estavam", () => {
    expect(matcher.test("/convite/abc_DEF-123")).toBe(false);
    expect(matcher.test("/")).toBe(true);
    expect(matcher.test("/pt-BR")).toBe(true);
    expect(matcher.test("/en/jogo/azul")).toBe(true);
    expect(matcher.test("/convites-da-casa")).toBe(true);
    expect(matcher.test("/api/chat")).toBe(false);
    expect(matcher.test("/_next/static/x")).toBe(false);
  });
});
