import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import { inviteCookieFor } from "@/lib/server/invite-cookie";
import { FREE_LIMITS, planFreeTier } from "@/lib/core/free-tier";
import { azulStore } from "../../helpers/chat";
import { MemoryInviteStore } from "../../helpers/memory-invite-store";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G4: GET /api/free with an invite cookie. Read only, but it checks the invite on every call.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));
const { GET } = await import("@/app/api/free/route");

const ENV = { FREE_API_KEY: "sk-ant-free-key-0000", FREE_TIER_SECRET: "f".repeat(32), DATABASE_URL: "postgresql://u:p@h/db" };
const NOW = new Date("2026-12-20T15:00:00Z");
const DAY_MS = 86_400_000;
const ID = "aaaaaaaaaaaaaaaaaaaaaa";

let usage: MemoryUsageStore;
let invites: MemoryInviteStore;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  const c = buildContainer(parseEnv(ENV), azulStore());
  usage = new MemoryUsageStore();
  invites = new MemoryInviteStore();
  current = { ...c, free: { ...c.free!, usage, invites } };
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

async function seedInvite(over: { enabled?: boolean; expiresAt?: Date; showName?: boolean; groupName?: string } = {}) {
  await invites.create({
    id: ID,
    codeHash: "h",
    groupName: over.groupName ?? "Loja Ludo",
    showName: over.showName ?? false,
    expiresAt: over.expiresAt ?? new Date(NOW.getTime() + 30 * DAY_MS),
    createdAt: NOW,
  });
  if (over.enabled === false) await invites.setEnabled(ID, false);
  invites.calls = [];
}

const cookie = (id = ID, key = current.free!.inviteKey) =>
  inviteCookieFor({ id, expiresAt: new Date(NOW.getTime() + 30 * DAY_MS) }, NOW, key, { secure: false })!.split(";")[0]!;

function get(opts: { cookie?: string; ip?: string | null } = {}) {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip !== null) headers["x-forwarded-for"] = opts.ip ?? "203.0.113.9";
  return GET(new Request("https://easyboardgame.example/api/free", { headers }));
}

describe("GET /api/free · com convite", () => {
  it("convite válido: limite 15 por dia, sem nome quando a loja não autorizou", async () => {
    await seedInvite();
    const res = await get({ cookie: cookie() });
    expect(await res.json()).toEqual({ enabled: true, limit: 15, questionsLeft: 15 });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(usage.of("reserve")).toEqual([]);
  });

  it("com autorização da loja, devolve o nome (e só então)", async () => {
    await seedInvite({ showName: true });
    expect(await (await get({ cookie: cookie() })).json()).toEqual({ enabled: true, limit: 15, questionsLeft: 15, inviteName: "Loja Ludo" });
  });

  it("nome em branco com autorização não vira faixa", async () => {
    await seedInvite({ showName: true, groupName: "   " });
    expect(await (await get({ cookie: cookie() })).json()).toEqual({ enabled: true, limit: 15, questionsLeft: 15 });
  });

  it("não precisa de IP legível com convite; sem convite precisaria", async () => {
    await seedInvite();
    expect((await (await get({ cookie: cookie(), ip: null })).json()).code).toBeUndefined();
    expect((await (await get({ ip: null })).json()).code).toBe("free_ip_unknown");
  });

  it("o saldo do dinheiro do convite bloqueia só esse convite (free_group_limit, volta no mês seguinte)", async () => {
    await seedInvite();
    const plan = planFreeTier({ personId: "x", ip: null, invite: { id: ID, enabled: true, expiresAt: new Date(NOW.getTime() + DAY_MS) } }, NOW, 1);
    if (!plan.ok) throw new Error();
    const c = plan.counters.find((x) => x.reason === "invite")!;
    usage.used.set(`${c.scope}|${c.subject ?? ""}|${c.period}`, FREE_LIMITS.inviteMonthMicros);
    const body = await (await get({ cookie: cookie() })).json();
    expect(body).toMatchObject({ enabled: true, limit: 15, questionsLeft: 15, code: "free_group_limit" });
    expect(new Date(body.resetsAt).toISOString()).toBe(c.periodEnd.toISOString());
  });

  it("convite desligado ou vencido: números do teste aberto, sem nome, e apaga o cookie rb_invite", async () => {
    for (const over of [{ enabled: false, showName: true }, { expiresAt: new Date(NOW.getTime() - 1), showName: true }]) {
      invites = new MemoryInviteStore();
      current = { ...current, free: { ...current.free!, invites } };
      await seedInvite(over);
      const res = await get({ cookie: cookie() });
      expect(await res.json()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
      const set = res.headers.getSetCookie();
      expect(set).toHaveLength(1);
      expect(set[0]).toMatch(/^rb_invite=;.*Max-Age=0/);
    }
  });

  it("desligar vale no pedido seguinte", async () => {
    await seedInvite({ showName: true });
    expect((await (await get({ cookie: cookie() })).json()).limit).toBe(15);
    await invites.setEnabled(ID, false);
    expect((await (await get({ cookie: cookie() })).json()).limit).toBe(5);
  });

  it("banco dos convites fora do ar: { enabled: false } (a tela volta a ser a de antes), sem cookie novo", async () => {
    await seedInvite();
    invites.fails = new Error("caiu");
    const res = await get({ cookie: cookie() });
    expect(await res.json()).toEqual({ enabled: false });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.getSetCookie()).toEqual([]);
  });

  it("cookie adulterado: teste aberto, sem ir ao banco e sem Set-Cookie", async () => {
    await seedInvite({ showName: true });
    const res = await get({ cookie: `${cookie()}x` });
    expect(await res.json()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(invites.calls).toEqual([]);
  });

  it("grátis desligado: nem olha o cookie do convite", async () => {
    const withCookie = cookie();
    current = { ...current, free: undefined };
    const res = await get({ cookie: withCookie });
    expect(await res.json()).toEqual({ enabled: false });
    expect(res.headers.getSetCookie()).toEqual([]);
  });
});
