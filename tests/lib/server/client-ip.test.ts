import { describe, expect, it } from "vitest";
import { clientIp } from "@/lib/server/client-ip";

// The IP used for the per-IP limit. On Vercel the platform sets x-forwarded-for itself (the
// client can't forge the first entry); x-real-ip is the fallback.

const h = (init: Record<string, string>) => new Headers(init);

describe("clientIp", () => {
  it("usa o primeiro endereço do x-forwarded-for, sem espaços", () => {
    expect(clientIp(h({ "x-forwarded-for": " 203.0.113.7 , 10.0.0.1" }))).toBe("203.0.113.7");
  });

  it("sem x-forwarded-for, usa o x-real-ip", () => {
    expect(clientIp(h({ "x-real-ip": "198.51.100.2" }))).toBe("198.51.100.2");
  });

  it("IPv6 passa inteiro", () => {
    expect(clientIp(h({ "x-forwarded-for": "2001:db8::1" }))).toBe("2001:db8::1");
  });

  it("sem cabeçalho ou com valor vazio → null", () => {
    expect(clientIp(h({}))).toBeNull();
    expect(clientIp(h({ "x-forwarded-for": " , " }))).toBeNull();
  });

  it("valor que não parece IP (lixo, muito longo) → null", () => {
    expect(clientIp(h({ "x-forwarded-for": "<script>" }))).toBeNull();
    expect(clientIp(h({ "x-real-ip": "1".repeat(100) }))).toBeNull();
  });
});
