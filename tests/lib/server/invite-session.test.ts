import { beforeEach, describe, expect, it, vi } from "vitest";
import { freeKeys } from "@/lib/server/free-person";
import { inviteCookieFor } from "@/lib/server/invite-cookie";
import { resolveInvite } from "@/lib/server/invite-session";
import { MemoryInviteStore } from "../../helpers/memory-invite-store";

// Phase G4: the invite is checked in the database on EVERY request, so turning it off works at once.

const NOW = new Date("2026-12-20T15:00:00Z");
const KEYS = freeKeys("s".repeat(32));
const ID = "aaaaaaaaaaaaaaaaaaaaaa";
const DAY_MS = 86_400_000;

let invites: MemoryInviteStore;
const deps = () => ({ invites, inviteKey: KEYS.invite });
const cookie = (id = ID, key = KEYS.invite) =>
  inviteCookieFor({ id, expiresAt: new Date(NOW.getTime() + 30 * DAY_MS) }, NOW, key, { secure: false })!.split(";")[0]!;

beforeEach(async () => {
  invites = new MemoryInviteStore();
  await invites.create({ id: ID, codeHash: "h", groupName: "Loja", showName: true, expiresAt: new Date(NOW.getTime() + 10 * DAY_MS), createdAt: NOW });
  invites.calls = [];
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("resolveInvite", () => {
  it("sem cookie de convite: none, sem ir ao banco", async () => {
    expect(await resolveInvite(deps(), null, NOW)).toEqual({ kind: "none" });
    expect(await resolveInvite(deps(), "rb_free=x.y", NOW)).toEqual({ kind: "none" });
    expect(invites.calls).toEqual([]);
  });

  it("cookie adulterado ou de outra chave: none, sem ir ao banco", async () => {
    expect(await resolveInvite(deps(), `${cookie()}x`, NOW)).toEqual({ kind: "none" });
    expect(await resolveInvite(deps(), cookie(ID, KEYS.cookie), NOW)).toEqual({ kind: "none" });
    expect(invites.calls).toEqual([]);
  });

  it("convite ligado e dentro da validade: valid, com o registro do banco", async () => {
    const r = await resolveInvite(deps(), `a=1; ${cookie()}`, NOW);
    expect(r.kind).toBe("valid");
    if (r.kind === "valid") expect(r.invite).toMatchObject({ id: ID, groupName: "Loja", showName: true, enabled: true });
    expect(invites.calls).toEqual(["findById"]);
  });

  it("confere o banco a cada pedido: desligar vale no pedido seguinte; ligar de novo também", async () => {
    expect((await resolveInvite(deps(), cookie(), NOW)).kind).toBe("valid");
    await invites.setEnabled(ID, false);
    expect((await resolveInvite(deps(), cookie(), NOW)).kind).toBe("gone");
    await invites.setEnabled(ID, true);
    expect((await resolveInvite(deps(), cookie(), NOW)).kind).toBe("valid");
  });

  it("convite vencido: gone (e renovar volta a valer)", async () => {
    const later = new Date(NOW.getTime() + 11 * DAY_MS);
    expect((await resolveInvite(deps(), cookie(), later)).kind).toBe("gone");
    await invites.renew(ID, new Date(later.getTime() + DAY_MS));
    expect((await resolveInvite(deps(), cookie(), later)).kind).toBe("valid");
  });

  it("cookie assinado de um convite que não existe mais: gone", async () => {
    expect(await resolveInvite(deps(), cookie("bbbbbbbbbbbbbbbbbbbbbb"), NOW)).toEqual({ kind: "gone" });
  });

  it("banco com erro: error (falha fechada), e o erro não vai inteiro para o log", async () => {
    invites.fails = new Error("caiu postgresql://u:senha@h/db");
    expect(await resolveInvite(deps(), cookie(), NOW)).toEqual({ kind: "error" });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("senha");
  });

  it("banco que não responde: error depois do prazo", async () => {
    invites.fails = "hang";
    expect(await resolveInvite(deps(), cookie(), NOW, 20)).toEqual({ kind: "error" });
  });
});
