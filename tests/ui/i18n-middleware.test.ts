import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import middleware from "@/middleware";

// Phase L decisions: both languages always have a prefix (/pt-BR/..., /en/...). A visit without
// a prefix is redirected by the browser language (Accept-Language); the NEXT_LOCALE cookie (the
// choice made in the switcher) wins over the browser. Every page advertises the other language
// (hreflang) in the `link` header.

function visit(pathname: string, headers: Record<string, string> = {}) {
  return middleware(new NextRequest(`http://localhost${pathname}`, { headers }));
}

describe("middleware de idioma", () => {
  it("navegador em inglês: / vai para /en", () => {
    const res = visit("/", { "accept-language": "en-US,en;q=0.9" });
    expect(res.status).toBe(307);
    expect(res.headers.get("location")).toBe("http://localhost/en");
  });

  it("navegador em português: / vai para /pt-BR", () => {
    const res = visit("/", { "accept-language": "pt-BR,pt;q=0.9,en;q=0.8" });
    expect(res.headers.get("location")).toBe("http://localhost/pt-BR");
  });

  it("idioma que o site não tem: cai no padrão, pt-BR", () => {
    const res = visit("/", { "accept-language": "fr-FR,fr;q=0.9" });
    expect(res.headers.get("location")).toBe("http://localhost/pt-BR");
  });

  it("mantém o caminho ao redirecionar (/tutorial → /en/tutorial)", () => {
    const res = visit("/tutorial", { "accept-language": "en" });
    expect(res.headers.get("location")).toBe("http://localhost/en/tutorial");
  });

  it("a escolha salva no cookie vale mais que o navegador", () => {
    const res = visit("/", { "accept-language": "pt-BR", cookie: "NEXT_LOCALE=en" });
    expect(res.headers.get("location")).toBe("http://localhost/en");
  });

  it("página com prefixo não redireciona e anuncia as duas versões (hreflang)", () => {
    const res = visit("/pt-BR/tutorial", { "accept-language": "en" });
    expect(res.headers.get("location")).toBeNull();
    const link = res.headers.get("link") ?? "";
    expect(link).toContain('<http://localhost/pt-BR/tutorial>; rel="alternate"; hreflang="pt-BR"');
    expect(link).toContain('<http://localhost/en/tutorial>; rel="alternate"; hreflang="en"');
    expect(link).toContain('hreflang="x-default"');
  });
});
