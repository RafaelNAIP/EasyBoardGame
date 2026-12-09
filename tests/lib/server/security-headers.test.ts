import { describe, expect, it } from "vitest";
import {
  contentSecurityPolicy,
  createNonce,
  staticSecurityHeaders,
} from "@/lib/server/security-headers";

/** Parses "a x y; b z" into { a: ["x", "y"], b: ["z"] } to check one directive at a time. */
function directives(csp: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const part of csp.split(";")) {
    const [name, ...values] = part.trim().split(/\s+/);
    if (name) out[name] = values;
  }
  return out;
}

const NONCE = "bm9uY2UtZml4by0xMjM0NQ==";
const NO_POSTHOG = { NEXT_PUBLIC_POSTHOG_KEY: "", NEXT_PUBLIC_POSTHOG_HOST: "" };

describe("contentSecurityPolicy · produção sem PostHog", () => {
  const csp = directives(contentSecurityPolicy({ nonce: NONCE, env: NO_POSTHOG, dev: false }));

  it("traz exatamente as diretivas esperadas", () => {
    expect(csp).toEqual({
      "default-src": ["'self'"],
      "script-src": ["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"],
      "style-src": ["'self'", "'unsafe-inline'"],
      "img-src": ["'self'"],
      "font-src": ["'self'"],
      "connect-src": ["'self'"],
      "object-src": ["'none'"],
      "base-uri": ["'none'"],
      "form-action": ["'self'"],
      "frame-ancestors": ["'none'"],
    });
  });

  it("script-src nunca aceita 'unsafe-inline' nem 'unsafe-eval' em produção", () => {
    expect(csp["script-src"]).not.toContain("'unsafe-inline'");
    expect(csp["script-src"]).not.toContain("'unsafe-eval'");
  });
});

describe("contentSecurityPolicy · PostHog em connect-src só com a chave pública", () => {
  it("sem chave (mesmo com host) → connect-src só 'self'", () => {
    const csp = contentSecurityPolicy({
      nonce: NONCE,
      env: { NEXT_PUBLIC_POSTHOG_KEY: "   ", NEXT_PUBLIC_POSTHOG_HOST: "https://us.i.posthog.com" },
      dev: false,
    });
    expect(directives(csp)["connect-src"]).toEqual(["'self'"]);
    expect(csp).not.toContain("posthog");
  });

  it("chave sem host → host da UE", () => {
    const csp = contentSecurityPolicy({ nonce: NONCE, env: { NEXT_PUBLIC_POSTHOG_KEY: "phc_x" }, dev: false });
    expect(directives(csp)["connect-src"]).toEqual(["'self'", "https://eu.i.posthog.com"]);
  });

  it("chave + host https próprio → só a origem desse host (sem caminho)", () => {
    const csp = contentSecurityPolicy({
      nonce: NONCE,
      env: { NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: "https://ph.exemplo.com/ingest/" },
      dev: false,
    });
    expect(directives(csp)["connect-src"]).toEqual(["'self'", "https://ph.exemplo.com"]);
  });

  it("chave + host http → cai no host da UE (mesma regra do cliente)", () => {
    const csp = contentSecurityPolicy({
      nonce: NONCE,
      env: { NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: "http://ph.exemplo.com" },
      dev: false,
    });
    expect(directives(csp)["connect-src"]).toEqual(["'self'", "https://eu.i.posthog.com"]);
  });

  it("host malicioso não injeta diretiva nova", () => {
    const csp = contentSecurityPolicy({
      nonce: NONCE,
      env: { NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: "https://a.com; script-src *" },
      dev: false,
    });
    const d = directives(csp);
    expect(d["script-src"]).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'"]);
    expect(d["connect-src"]).toEqual(["'self'"]);
    expect(csp).not.toContain("*");
  });
});

describe("contentSecurityPolicy · desenvolvimento", () => {
  it("dev → script-src ganha 'unsafe-eval' (o React precisa dele no next dev) e o resto não muda", () => {
    const prod = directives(contentSecurityPolicy({ nonce: NONCE, env: NO_POSTHOG, dev: false }));
    const dev = directives(contentSecurityPolicy({ nonce: NONCE, env: NO_POSTHOG, dev: true }));
    expect(dev["script-src"]).toEqual(["'self'", `'nonce-${NONCE}'`, "'strict-dynamic'", "'unsafe-eval'"]);
    expect({ ...dev, "script-src": [] }).toEqual({ ...prod, "script-src": [] });
  });
});

describe("contentSecurityPolicy · nonce inválido", () => {
  it.each(["", "abc def", "abc;script-src *", "abc'", "ação"])("recusa %j", (nonce) => {
    expect(() => contentSecurityPolicy({ nonce, env: NO_POSTHOG, dev: false })).toThrow(/nonce/);
  });
});

describe("createNonce", () => {
  it("base64 de 16 bytes, diferente a cada chamada", () => {
    const nonces = Array.from({ length: 50 }, () => createNonce());
    for (const n of nonces) {
      expect(n).toMatch(/^[A-Za-z0-9+/]{22}==$/);
      expect(atob(n)).toHaveLength(16);
    }
    expect(new Set(nonces).size).toBe(50);
  });

  it("serve de nonce para a CSP", () => {
    const nonce = createNonce();
    expect(directives(contentSecurityPolicy({ nonce, env: NO_POSTHOG, dev: false }))["script-src"]).toContain(
      `'nonce-${nonce}'`,
    );
  });
});

describe("staticSecurityHeaders", () => {
  it("cabeçalhos fixos de todas as respostas", () => {
    expect(staticSecurityHeaders()).toEqual({
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Frame-Options": "DENY",
      "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    });
  });
});
