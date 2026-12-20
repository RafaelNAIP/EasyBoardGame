import { describe, expect, it } from "vitest";
import { isSameSiteRequest } from "@/lib/server/free-origin";

// Phase G2: the free balance serves only requests that come from our own pages. A browser always
// sends Origin on a POST fetch, and another site cannot forge it. No Origin (the Android app, curl)
// or a different one → no free tier.

const URL_OF = "https://easyboardgame.example/api/chat";

const headers = (h: Record<string, string>) => new Headers(h);

describe("isSameSiteRequest", () => {
  it("Origin com o mesmo host do pedido → vale", () => {
    expect(isSameSiteRequest(headers({ origin: "https://easyboardgame.example", host: "easyboardgame.example" }), URL_OF)).toBe(true);
  });

  it("sem cabeçalho Host, compara com o host da URL do pedido", () => {
    expect(isSameSiteRequest(headers({ origin: "https://easyboardgame.example" }), URL_OF)).toBe(true);
  });

  it("sem Origin → não vale (app Android, curl)", () => {
    expect(isSameSiteRequest(headers({ host: "easyboardgame.example" }), URL_OF)).toBe(false);
  });

  it("Origin de outro site → não vale", () => {
    expect(isSameSiteRequest(headers({ origin: "https://outro.example", host: "easyboardgame.example" }), URL_OF)).toBe(false);
  });

  it("subdomínio e domínio parecido não valem", () => {
    for (const origin of [
      "https://evil.easyboardgame.example",
      "https://easyboardgame.example.evil.com",
      "https://easyboardgame.exampl",
    ]) {
      expect(isSameSiteRequest(headers({ origin, host: "easyboardgame.example" }), URL_OF), origin).toBe(false);
    }
  });

  it("porta diferente é outro host", () => {
    expect(isSameSiteRequest(headers({ origin: "http://localhost:3001", host: "localhost:3000" }), "http://localhost:3000/api/chat")).toBe(false);
    expect(isSameSiteRequest(headers({ origin: "http://localhost:3000", host: "localhost:3000" }), "http://localhost:3000/api/chat")).toBe(true);
  });

  it("Origin 'null', vazio ou que não é URL → não vale", () => {
    for (const origin of ["null", "", "não é url", "easyboardgame.example"]) {
      expect(isSameSiteRequest(headers({ origin, host: "easyboardgame.example" }), URL_OF), origin).toBe(false);
    }
  });

  it("Origin com o host certo mas esquema que não é http(s) não vale", () => {
    expect(isSameSiteRequest(headers({ origin: "ftp://easyboardgame.example", host: "easyboardgame.example" }), URL_OF)).toBe(false);
  });
});
