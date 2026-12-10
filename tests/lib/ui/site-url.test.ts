import { describe, expect, it } from "vitest";
import { siteUrl } from "@/lib/ui/site";

// V4: the share image needs an absolute URL. On Vercel, the production domain comes from
// VERCEL_PROJECT_PRODUCTION_URL (no protocol); anywhere else there is none and Next uses its own.
describe("siteUrl", () => {
  it("na Vercel: o domínio de produção, com https", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "exemplo.vercel.app" })?.href).toBe("https://exemplo.vercel.app/");
  });

  it("espaços nas pontas não estragam o domínio", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: " exemplo.vercel.app\n" })?.href).toBe("https://exemplo.vercel.app/");
  });

  it("fora da Vercel ou vazio: nenhum", () => {
    expect(siteUrl({})).toBeUndefined();
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "" })).toBeUndefined();
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "  " })).toBeUndefined();
  });

  it("valor que não é um domínio: nenhum (não quebra a página)", () => {
    expect(siteUrl({ VERCEL_PROJECT_PRODUCTION_URL: "não é domínio/" })).toBeUndefined();
  });
});
