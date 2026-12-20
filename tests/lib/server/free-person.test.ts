import { describe, expect, it } from "vitest";
import { FREE_COOKIE_NAME, freeKeys, identifyPerson } from "@/lib/server/free-person";

// Phase G2: the free tier knows a person only by a random id in a signed cookie. A missing or
// forged cookie gets a fresh id; the signature is checked in constant time and the cookie key is
// never the same as the key that hashes the counters.

const SECRET = "s".repeat(32);
const KEYS = freeKeys(SECRET);
const ID_FORMAT = /^[A-Za-z0-9_-]{22}$/;

function cookieOf(setCookie: string): string {
  return setCookie.split(";")[0]!;
}

describe("identifyPerson", () => {
  it("sem cookie → id novo, aleatório, e um Set-Cookie para guardá-lo", () => {
    const a = identifyPerson(null, KEYS.cookie, { secure: true });
    const b = identifyPerson(null, KEYS.cookie, { secure: true });
    expect(a.personId).toMatch(ID_FORMAT);
    expect(a.personId).not.toBe(b.personId);
    expect(a.setCookie).toMatch(new RegExp(`^${FREE_COOKIE_NAME}=${a.personId}\\.`));
  });

  it("o Set-Cookie é HttpOnly, SameSite=Lax, Path=/, 35 dias e Secure em produção", () => {
    const { setCookie } = identifyPerson(null, KEYS.cookie, { secure: true });
    const attrs = setCookie!.split("; ").slice(1);
    expect(attrs.sort()).toEqual(["HttpOnly", "Max-Age=3024000", "Path=/", "SameSite=Lax", "Secure"].sort());
  });

  it("fora de produção não leva Secure (http://localhost)", () => {
    const { setCookie } = identifyPerson(null, KEYS.cookie, { secure: false });
    expect(setCookie).not.toMatch(/Secure/);
    expect(setCookie).toMatch(/HttpOnly/);
  });

  it("cookie válido → o mesmo id, e nada de Set-Cookie novo", () => {
    const first = identifyPerson(null, KEYS.cookie, { secure: true });
    const again = identifyPerson(`other=1; ${cookieOf(first.setCookie!)}; x=y`, KEYS.cookie, { secure: true });
    expect(again).toEqual({ personId: first.personId, setCookie: null });
  });

  it("id trocado com a assinatura antiga → id novo", () => {
    const first = identifyPerson(null, KEYS.cookie, { secure: true });
    const sig = cookieOf(first.setCookie!).split(".")[1];
    const forged = identifyPerson(`${FREE_COOKIE_NAME}=${"A".repeat(22)}.${sig}`, KEYS.cookie, { secure: true });
    expect(forged.personId).not.toBe("A".repeat(22));
    expect(forged.setCookie).not.toBeNull();
  });

  it("assinatura adulterada (um caractere), vazia ou de tamanho errado → id novo", () => {
    const first = identifyPerson(null, KEYS.cookie, { secure: true });
    const [name, rest] = cookieOf(first.setCookie!).split("=") as [string, string];
    const [id, sig] = rest.split(".") as [string, string];
    const flipped = sig.slice(0, -1) + (sig.endsWith("A") ? "B" : "A");
    for (const bad of [`${id}.${flipped}`, `${id}.`, id, `${id}.${sig}extra`, `${id}.${sig.slice(1)}`, "."]) {
      const r = identifyPerson(`${name}=${bad}`, KEYS.cookie, { secure: true });
      expect(r.personId, bad).not.toBe(id);
      expect(r.setCookie, bad).not.toBeNull();
    }
  });

  it("cookie assinado com outro segredo não vale", () => {
    const other = identifyPerson(null, freeKeys("o".repeat(32)).cookie, { secure: true });
    const r = identifyPerson(cookieOf(other.setCookie!), KEYS.cookie, { secure: true });
    expect(r.personId).not.toBe(other.personId);
    expect(r.setCookie).not.toBeNull();
  });

  it("cookie de um id mal formado não vale, mesmo com assinatura certa de outro texto", () => {
    const r = identifyPerson(`${FREE_COOKIE_NAME}=../../etc.xxxx`, KEYS.cookie, { secure: true });
    expect(r.personId).toMatch(ID_FORMAT);
    expect(r.setCookie).not.toBeNull();
  });
});

describe("freeKeys · separação de domínio", () => {
  it("a chave do cookie e a dos contadores são diferentes entre si e do segredo", () => {
    expect(KEYS.cookie).not.toBe(KEYS.counters);
    expect(KEYS.cookie).not.toBe(SECRET);
    expect(KEYS.counters).not.toBe(SECRET);
  });

  it("é determinística (o mesmo segredo dá as mesmas chaves) e muda com o segredo", () => {
    expect(freeKeys(SECRET)).toEqual(KEYS);
    expect(freeKeys("t".repeat(32))).not.toEqual(KEYS);
  });

  it("uma assinatura de cookie não serve como chave dos contadores", () => {
    expect(KEYS.cookie).toMatch(/^[0-9a-f]{64}$/);
    expect(KEYS.counters).toMatch(/^[0-9a-f]{64}$/);
  });
});
