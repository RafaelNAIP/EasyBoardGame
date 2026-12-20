import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import { identifyPerson } from "@/lib/server/free-person";
import { inviteCookieFor } from "@/lib/server/invite-cookie";
import { FREE_LIMITS } from "@/lib/core/free-tier";
import { USER_KEY, azulStore, sseChunks, textModel } from "../../helpers/chat";
import { MemoryInviteStore } from "../../helpers/memory-invite-store";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G4: POST /api/chat with an invite cookie. The invite is read from the database on EVERY request.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));
const { POST } = await import("@/app/api/chat/route");

const FREE_KEY = "sk-ant-free-key-0000";
const ORIGIN = "https://easyboardgame.example";
const ENV = { FREE_API_KEY: FREE_KEY, FREE_TIER_SECRET: "f".repeat(32), DATABASE_URL: "postgresql://u:p@h/db" };
const NOW = new Date("2026-12-20T15:00:00Z");
const DAY_MS = 86_400_000;
const ID = "aaaaaaaaaaaaaaaaaaaaaa";

let usage: MemoryUsageStore;
let invites: MemoryInviteStore;
let modelFor: ReturnType<typeof vi.fn>;

function useContainer() {
  const c = buildContainer(parseEnv(ENV), azulStore());
  usage = new MemoryUsageStore();
  invites = new MemoryInviteStore();
  modelFor = vi.fn(() => textModel("Vence quem tiver mais."));
  current = { ...c, modelFor, free: { ...c.free!, usage, invites } };
}

async function seedInvite(over: { enabled?: boolean; expiresAt?: Date } = {}) {
  await invites.create({
    id: ID,
    codeHash: "h",
    groupName: "Loja Ludo",
    showName: true,
    expiresAt: over.expiresAt ?? new Date(NOW.getTime() + 30 * DAY_MS),
    createdAt: NOW,
  });
  if (over.enabled === false) await invites.setEnabled(ID, false);
  invites.calls = [];
}

const inviteCookie = (id = ID, key = current.free!.inviteKey) =>
  inviteCookieFor({ id, expiresAt: new Date(NOW.getTime() + 30 * DAY_MS) }, NOW, key, { secure: false })!.split(";")[0]!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  useContainer();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const body = () => ({ gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }] });

function post(opts: { cookie?: string; key?: string; ip?: string | null; origin?: string | null } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "easyboardgame.example" };
  const origin = "origin" in opts ? opts.origin : ORIGIN;
  if (origin) headers.origin = origin;
  if (opts.key) headers["x-llm-key"] = opts.key;
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip !== null) headers["x-forwarded-for"] = opts.ip ?? "203.0.113.9";
  return POST(new Request(`${ORIGIN}/api/chat`, { method: "POST", headers, body: JSON.stringify(body()) }));
}

const setCookies = (res: Response) => res.headers.getSetCookie();
const metaOf = async (res: Response) => (await sseChunks(res)).find((c) => c.type === "finish")?.messageMetadata as Record<string, unknown>;
const reserved = () => {
  const call = usage.of("reserve")[0];
  if (call?.op !== "reserve") throw new Error("sem reserva");
  return call.counters;
};

describe("POST /api/chat · com convite válido", () => {
  it("15 perguntas por dia por pessoa, saldo do convite, sem contador de IP nem do teste aberto", async () => {
    await seedInvite();
    const res = await post({ cookie: inviteCookie() });
    expect(res.status).toBe(200);
    expect((await metaOf(res)).free).toEqual({ questionsLeft: 14 });
    const counters = reserved();
    expect(counters.map((c) => c.scope)).toEqual(["person", "invite", "site", "site"]);
    expect(counters[0]).toMatchObject({ scope: "person", limit: FREE_LIMITS.invitePersonPerDay });
    expect(counters[1]).toMatchObject({ scope: "invite", subject: ID, limit: FREE_LIMITS.inviteMonthMicros, money: true });
    expect(counters.some((c) => c.scope === "ip" || c.scope === "group")).toBe(false);
  });

  it("serve mesmo sem IP legível (a loja divide a rede; o convite dispensa o limite de IP)", async () => {
    await seedInvite();
    const res = await post({ cookie: inviteCookie(), ip: null });
    expect(res.status).toBe(200);
  });

  it("a pessoa ainda recebe o cookie dela (rb_free), e o cookie do convite não é reenviado", async () => {
    await seedInvite();
    const res = await post({ cookie: inviteCookie() });
    expect(setCookies(res).map((c) => c.split("=")[0])).toEqual(["rb_free"]);
  });

  it("confere o banco a cada pedido", async () => {
    await seedInvite();
    const cookie = inviteCookie();
    await (await post({ cookie })).text();
    await (await post({ cookie })).text();
    expect(invites.calls).toEqual(["findById", "findById"]);
  });
});

describe("POST /api/chat · convite que não vale mais", () => {
  it.each([
    ["desligado", { enabled: false }],
    ["vencido", { expiresAt: new Date(NOW.getTime() - 1000) }],
  ])("%s: 429 free_invite_unavailable uma vez, nenhuma reserva, modelo não chamado e cookie rb_invite apagado", async (_n, over) => {
    await seedInvite(over);
    const res = await post({ cookie: inviteCookie() });
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("free_invite_unavailable");
    expect(usage.of("reserve")).toEqual([]);
    expect(modelFor).not.toHaveBeenCalled();
    const cleared = setCookies(res).find((c) => c.startsWith("rb_invite="));
    expect(cleared).toMatch(/^rb_invite=;/);
    expect(cleared).toContain("Max-Age=0");
  });

  it("na pergunta seguinte, sem o cookie apagado, a pessoa segue no teste aberto (5 por dia, contador de IP)", async () => {
    await seedInvite({ enabled: false });
    const first = await post({ cookie: inviteCookie() });
    await first.text();
    const personCookie = setCookies(first).find((c) => c.startsWith("rb_free="))!.split(";")[0]!;
    usage.calls = [];
    const next = await post({ cookie: personCookie });
    expect(next.status).toBe(200);
    expect((await metaOf(next)).free).toEqual({ questionsLeft: 4 });
    expect(reserved().map((c) => c.scope)).toEqual(["person", "ip", "group", "site", "site"]);
  });

  it("convite apagado do banco (cookie genuíno, id sumiu): o mesmo, com o cookie apagado", async () => {
    const res = await post({ cookie: inviteCookie("bbbbbbbbbbbbbbbbbbbbbb") });
    expect((await res.json()).code).toBe("free_invite_unavailable");
    expect(setCookies(res).some((c) => c.startsWith("rb_invite=;"))).toBe(true);
  });

  it("desligar vale na hora: a pergunta seguinte já é recusada", async () => {
    await seedInvite();
    const cookie = inviteCookie();
    await (await post({ cookie })).text();
    await invites.setEnabled(ID, false);
    expect((await post({ cookie })).status).toBe(429);
  });
});

describe("POST /api/chat · outros casos do convite", () => {
  it("banco dos convites fora do ar: falha fechada (503 free_unavailable), sem reserva nem modelo", async () => {
    await seedInvite();
    invites.fails = new Error("caiu");
    const res = await post({ cookie: inviteCookie() });
    expect(res.status).toBe(503);
    expect((await res.json()).code).toBe("free_unavailable");
    expect(usage.calls).toEqual([]);
    expect(modelFor).not.toHaveBeenCalled();
  });

  it("cookie de convite adulterado ou assinado com outra chave: ignorado, teste aberto, sem ir ao banco", async () => {
    await seedInvite();
    for (const cookie of [`${inviteCookie()}x`, inviteCookie(ID, "k".repeat(64))]) {
      usage.calls = [];
      const res = await post({ cookie });
      expect(res.status).toBe(200);
      expect(reserved().map((c) => c.scope)).toEqual(["person", "ip", "group", "site", "site"]);
      expect(setCookies(res).some((c) => c.startsWith("rb_invite="))).toBe(false);
    }
    expect(invites.calls).toEqual([]);
  });

  it("o cookie da pessoa (rb_free) não vale como convite", async () => {
    await seedInvite();
    const person = identifyPerson(null, current.free!.cookieKey, { secure: false }).setCookie!.split(";")[0]!;
    const res = await post({ cookie: person.replace("rb_free", "rb_invite") });
    expect(reserved().map((c) => c.scope)).toEqual(["person", "ip", "group", "site", "site"]);
    expect(res.status).toBe(200);
  });

  it("a chave própria sempre ganha: com convite no cookie, nada é conferido nem contado", async () => {
    await seedInvite({ enabled: false });
    const res = await post({ cookie: inviteCookie(), key: USER_KEY });
    expect(res.status).toBe(200);
    expect(usage.calls).toEqual([]);
    expect(invites.calls).toEqual([]);
    expect(modelFor).toHaveBeenCalledWith(USER_KEY, expect.any(String));
    expect(setCookies(res)).toEqual([]);
  });

  it("o convite só vale para pedidos do próprio site (sem Origin ou de outro site, nada de grátis)", async () => {
    await seedInvite();
    for (const origin of [null, "https://outro.example"]) {
      const res = await post({ cookie: inviteCookie(), origin });
      expect(res.status).toBe(401);
    }
    expect(usage.calls).toEqual([]);
    expect(invites.calls).toEqual([]);
  });
});
