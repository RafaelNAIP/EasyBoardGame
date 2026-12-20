import { describe, expect, it } from "vitest";
import { freeKeys } from "@/lib/server/free-person";
import {
  INVITE_COOKIE_NAME,
  clearInviteCookie,
  inviteCookieFor,
  readInviteId,
} from "@/lib/server/invite-cookie";

// Phase G4: the signed cookie holds the invite's ID (never the code), under a key of its own.

const SECRET = "s".repeat(32);
const KEYS = freeKeys(SECRET);
const ID = "aaaaaaaaaaaaaaaaaaaaaa";
const NOW = new Date("2026-12-20T12:00:00Z");
const DAY_MS = 24 * 60 * 60 * 1000;

const header = (setCookie: string) => setCookie.split(";")[0]!;

describe("freeKeys · chave do convite", () => {
  it("é uma terceira chave, diferente do cookie da pessoa e dos contadores, e depende do segredo", () => {
    expect(KEYS.invite).toMatch(/^[0-9a-f]{64}$/);
    expect(KEYS.invite).not.toBe(KEYS.cookie);
    expect(KEYS.invite).not.toBe(KEYS.counters);
    expect(freeKeys("t".repeat(32)).invite).not.toBe(KEYS.invite);
  });
});

describe("inviteCookieFor", () => {
  it("nome rb_invite; valor é <id>.<assinatura>; HttpOnly, SameSite=Lax, Path=/", () => {
    const c = inviteCookieFor({ id: ID, expiresAt: new Date(NOW.getTime() + 90 * DAY_MS) }, NOW, KEYS.invite, { secure: false })!;
    expect(INVITE_COOKIE_NAME).toBe("rb_invite");
    expect(c).toMatch(/^rb_invite=aaaaaaaaaaaaaaaaaaaaaa\.[A-Za-z0-9_-]{43}; /);
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("Path=/");
    expect(c).not.toContain("Secure");
  });
  it("Secure em produção", () => {
    const c = inviteCookieFor({ id: ID, expiresAt: new Date(NOW.getTime() + DAY_MS) }, NOW, KEYS.invite, { secure: true })!;
    expect(c).toContain("; Secure");
  });
  it("Max-Age: 35 dias no máximo; menos se o convite vence antes", () => {
    const long = inviteCookieFor({ id: ID, expiresAt: new Date(NOW.getTime() + 90 * DAY_MS) }, NOW, KEYS.invite, { secure: false })!;
    expect(long).toContain(`Max-Age=${35 * 86400}`);
    const short = inviteCookieFor({ id: ID, expiresAt: new Date(NOW.getTime() + 2 * DAY_MS) }, NOW, KEYS.invite, { secure: false })!;
    expect(short).toContain(`Max-Age=${2 * 86400}`);
  });
  it("convite que já venceu: não entrega cookie", () => {
    expect(inviteCookieFor({ id: ID, expiresAt: NOW }, NOW, KEYS.invite, { secure: false })).toBeNull();
  });
});

describe("readInviteId", () => {
  const make = () => header(inviteCookieFor({ id: ID, expiresAt: new Date(NOW.getTime() + DAY_MS) }, NOW, KEYS.invite, { secure: false })!);

  it("devolve o id de um cookie válido, entre outros cookies", () => {
    expect(readInviteId(`a=1; ${make()}; rb_free=x.y`, KEYS.invite)).toBe(ID);
  });
  it("sem cookie, vazio ou nulo: null", () => {
    expect(readInviteId(null, KEYS.invite)).toBeNull();
    expect(readInviteId("", KEYS.invite)).toBeNull();
    expect(readInviteId("rb_invite=", KEYS.invite)).toBeNull();
  });
  it("assinatura adulterada: null", () => {
    const v = make();
    expect(readInviteId(v.slice(0, -2) + (v.endsWith("AA") ? "BB" : "AA"), KEYS.invite)).toBeNull();
  });
  it("id trocado mantendo a assinatura: null", () => {
    const sig = make().split(".")[1]!;
    expect(readInviteId(`rb_invite=bbbbbbbbbbbbbbbbbbbbbb.${sig}`, KEYS.invite)).toBeNull();
  });
  it("assinado com a chave da pessoa ou dos contadores: null (as chaves são separadas)", () => {
    const own = make();
    expect(readInviteId(own, KEYS.cookie)).toBeNull();
    expect(readInviteId(own, KEYS.counters)).toBeNull();
    const withPersonKey = header(inviteCookieFor({ id: ID, expiresAt: new Date(NOW.getTime() + DAY_MS) }, NOW, KEYS.cookie, { secure: false })!);
    expect(readInviteId(withPersonKey, KEYS.invite)).toBeNull();
  });
  it("o cookie da pessoa (rb_free) não vale como convite", () => {
    expect(readInviteId(`rb_free=${make().slice("rb_invite=".length)}`, KEYS.invite)).toBeNull();
  });
  it("id fora do formato: null", () => {
    expect(readInviteId("rb_invite=curto.assinatura", KEYS.invite)).toBeNull();
  });
});

describe("clearInviteCookie", () => {
  it("apaga: valor vazio, Max-Age=0, mesmo caminho e atributos", () => {
    const c = clearInviteCookie({ secure: true });
    expect(c).toMatch(/^rb_invite=; /);
    expect(c).toContain("Max-Age=0");
    expect(c).toContain("Path=/");
    expect(c).toContain("HttpOnly");
    expect(c).toContain("SameSite=Lax");
    expect(c).toContain("; Secure");
    expect(clearInviteCookie({ secure: false })).not.toContain("Secure");
  });
});
