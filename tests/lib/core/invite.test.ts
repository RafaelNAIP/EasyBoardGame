import { describe, expect, it } from "vitest";
import {
  DEFAULT_INVITE_DAYS,
  inviteCookieMaxAgeSeconds,
  inviteDisplayName,
  inviteStatus,
  type Invite,
} from "@/lib/core/invite";

// Phase G4: the pure rules of an invite (valid or not, how long its cookie lives, whether its name shows).

const NOW = new Date("2026-12-20T12:00:00Z");
const DAY = 24 * 60 * 60;

function invite(over: Partial<Invite> = {}): Invite {
  return {
    id: "aaaaaaaaaaaaaaaaaaaaaa",
    groupName: "Loja Ludo",
    showName: false,
    expiresAt: new Date("2027-01-19T12:00:00Z"),
    enabled: true,
    createdAt: new Date("2026-12-20T11:00:00Z"),
    ...over,
  };
}

describe("inviteStatus", () => {
  it("ligado e dentro da validade: ok", () => {
    expect(inviteStatus(invite(), NOW)).toBe("ok");
  });
  it("desligado: off, mesmo dentro da validade", () => {
    expect(inviteStatus(invite({ enabled: false }), NOW)).toBe("off");
  });
  it("vence no instante exato da validade (não vale nesse milissegundo)", () => {
    expect(inviteStatus(invite({ expiresAt: new Date(NOW.getTime() + 1) }), NOW)).toBe("ok");
    expect(inviteStatus(invite({ expiresAt: NOW }), NOW)).toBe("expired");
    expect(inviteStatus(invite({ expiresAt: new Date(NOW.getTime() - 1) }), NOW)).toBe("expired");
  });
  it("desligado e vencido: off (o desligamento manda)", () => {
    expect(inviteStatus(invite({ enabled: false, expiresAt: new Date(0) }), NOW)).toBe("off");
  });
});

describe("inviteCookieMaxAgeSeconds", () => {
  it("convite de 30 dias: o cookie dura até o fim da validade, não 35 dias", () => {
    expect(inviteCookieMaxAgeSeconds(new Date(NOW.getTime() + 30 * DAY * 1000), NOW)).toBe(30 * DAY);
  });
  it("convite de 90 dias: o cookie é cortado em 35 dias", () => {
    expect(inviteCookieMaxAgeSeconds(new Date(NOW.getTime() + 90 * DAY * 1000), NOW)).toBe(35 * DAY);
  });
  it("faltando 1,5 s: arredonda para baixo, nunca passa da validade", () => {
    expect(inviteCookieMaxAgeSeconds(new Date(NOW.getTime() + 1500), NOW)).toBe(1);
  });
  it("já vencido ou faltando menos de 1 s: 0 (sem cookie)", () => {
    expect(inviteCookieMaxAgeSeconds(NOW, NOW)).toBe(0);
    expect(inviteCookieMaxAgeSeconds(new Date(NOW.getTime() + 999), NOW)).toBe(0);
    expect(inviteCookieMaxAgeSeconds(new Date(NOW.getTime() - DAY * 1000), NOW)).toBe(0);
  });
});

describe("inviteDisplayName", () => {
  it("só devolve o nome quando a loja autorizou", () => {
    expect(inviteDisplayName(invite({ showName: false }))).toBeUndefined();
    expect(inviteDisplayName(invite({ showName: true }))).toBe("Loja Ludo");
  });
  it("tira espaços das pontas; nome em branco não vira faixa", () => {
    expect(inviteDisplayName(invite({ showName: true, groupName: "  Loja Ludo \n" }))).toBe("Loja Ludo");
    expect(inviteDisplayName(invite({ showName: true, groupName: "   " }))).toBeUndefined();
  });
});

describe("padrão", () => {
  it("convite novo vale 30 dias", () => {
    expect(DEFAULT_INVITE_DAYS).toBe(30);
  });
});
