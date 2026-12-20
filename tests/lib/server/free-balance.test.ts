import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import { identifyPerson } from "@/lib/server/free-person";
import { readFreeBalance } from "@/lib/server/free-balance";
import { FREE_LIMITS, planFreeTier, saoPauloDay, saoPauloMonth } from "@/lib/core/free-tier";
import type { UsageCounter } from "@/lib/core/ports";
import { FREE_RESERVE_TIMEOUT_MS } from "@/lib/core/limits";
import { azulStore } from "../../helpers/chat";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G3: GET /api/free. Read only: it never reserves, never calls the model, never sets a cookie.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));
const { GET } = await import("@/app/api/free/route");

const T0 = new Date("2026-12-19T15:00:00Z"); // 12:00 in São Paulo
const ENV = { FREE_API_KEY: "sk-ant-free-key-0000", FREE_TIER_SECRET: "f".repeat(32), DATABASE_URL: "postgresql://u:p@h/db" };
const IP = "203.0.113.9";

let usage: MemoryUsageStore;
let modelFor: ReturnType<typeof vi.fn>;

function useContainer(env: Record<string, string> = ENV) {
  const c = buildContainer(parseEnv(env), azulStore());
  usage = new MemoryUsageStore();
  modelFor = vi.fn();
  current = { ...c, modelFor, ...(c.free ? { free: { ...c.free, usage } } : {}) };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  useContainer();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function get(opts: { cookie?: string; ip?: string | null } = {}) {
  const headers: Record<string, string> = {};
  if (opts.cookie) headers.cookie = opts.cookie;
  if (opts.ip !== null) headers["x-forwarded-for"] = opts.ip ?? IP;
  return GET(new Request("https://easyboardgame.example/api/free", { headers }));
}

/** A person with a valid cookie: its Cookie header and id. */
function person() {
  const made = identifyPerson(null, current.free!.cookieKey, { secure: false });
  return { cookie: made.setCookie!.split(";")[0]!, id: made.personId };
}

/** Sets the use of the counters of one reason, as the reservation would have left them. */
function seed(reason: UsageCounter["scope"], n: number, personId = "alguem") {
  const plan = planFreeTier({ personId, ip: IP, invite: null }, T0, 1);
  if (!plan.ok) throw new Error();
  const c = plan.counters.find((x) => x.reason === reason || x.scope === reason)!;
  usage.used.set(`${c.scope}|${c.subject ?? ""}|${c.period}`, n);
}

describe("GET /api/free", () => {
  it("grátis desligado (sem as variáveis) → { enabled: false }, sem cache", async () => {
    useContainer({});
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: false });
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("ligado, pessoa sem cookie → limite cheio, sem criar cookie, sem reservar nem chamar o modelo", async () => {
    const res = await get();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("set-cookie")).toBeNull();
    expect(usage.calls).toEqual([]);
    expect(modelFor).not.toHaveBeenCalled();
  });

  it("não exige Origin (um GET do próprio site não manda)", async () => {
    const res = await get();
    expect(res.headers.get("origin")).toBeNull();
    expect((await res.json()).enabled).toBe(true);
  });

  it("pessoa com cookie: o saldo é o limite menos o que ela usou", async () => {
    const p = person();
    seed("person", 2, p.id);
    expect(await (await get({ cookie: p.cookie })).json()).toEqual({ enabled: true, limit: 5, questionsLeft: 3 });
  });

  it("cookie adulterado conta como pessoa sem cookie (limite cheio) e não renova o cookie", async () => {
    const p = person();
    seed("person", 5, p.id);
    const res = await get({ cookie: `${p.cookie}x` });
    expect(await res.json()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("pessoa no limite → código e volta amanhã (fim do dia de São Paulo)", async () => {
    const p = person();
    seed("person", 5, p.id);
    expect(await (await get({ cookie: p.cookie })).json()).toEqual({
      enabled: true,
      limit: 5,
      questionsLeft: 0,
      code: "free_person_limit",
      resetsAt: saoPauloDay(T0).endsAt.toISOString(),
    });
  });

  it.each([
    ["ip", FREE_LIMITS.openIpPerDay, "free_ip_limit", () => saoPauloDay(T0).endsAt],
    ["group", FREE_LIMITS.openGroupMonthMicros, "free_group_limit", () => saoPauloMonth(T0).endsAt],
    ["site_day", FREE_LIMITS.siteDayMicros, "free_site_day_limit", () => saoPauloDay(T0).endsAt],
    ["site_month", FREE_LIMITS.siteMonthMicros, "free_site_month_limit", () => saoPauloMonth(T0).endsAt],
  ] as const)("bloqueio de %s → o mesmo código e resetsAt do POST, com as fichas da pessoa intactas", async (reason, used, code, ends) => {
    seed(reason, used);
    expect(await (await get()).json()).toEqual({ enabled: true, limit: 5, questionsLeft: 5, code, resetsAt: ends().toISOString() });
  });

  it("sem IP conhecido no teste aberto → free_ip_unknown, sem data", async () => {
    expect(await (await get({ ip: null })).json()).toEqual({ enabled: true, limit: 5, questionsLeft: 5, code: "free_ip_unknown" });
  });

  it("banco com erro → { enabled: false } e o erro vai só para o log", async () => {
    usage.read = async () => {
      throw new Error("conexão caiu postgresql://u:senha@h/db");
    };
    const res = await get();
    expect(await res.json()).toEqual({ enabled: false });
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("senha");
  });

  it("a resposta só tem os campos públicos: nada de id, IP, hash ou dinheiro", async () => {
    const p = person();
    seed("person", 1, p.id);
    seed("site_day", 1234);
    const text = JSON.stringify(await (await get({ cookie: p.cookie })).json());
    expect(Object.keys(JSON.parse(text)).sort()).toEqual(["enabled", "limit", "questionsLeft"]);
    expect(text).not.toContain(p.id);
    expect(text).not.toContain(IP);
    expect(text).not.toContain("1234");
  });
});

describe("GET /api/free · tempo", () => {
  it("banco que não responde → { enabled: false } no limite de tempo da reserva, sem esperar mais", async () => {
    // The beforeEach fakes only Date; this test needs setTimeout too.
    vi.useRealTimers();
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    usage.read = () => new Promise(() => {});
    const pending = get();
    await vi.advanceTimersByTimeAsync(FREE_RESERVE_TIMEOUT_MS - 1);
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await (await pending).json()).toEqual({ enabled: false });
  });
});

describe("readFreeBalance · tempo", () => {
  it("banco que não responde → { enabled: false } depois do limite de tempo", async () => {
    const hang = new MemoryUsageStore();
    hang.read = () => new Promise(() => {});
    const body = await readFreeBalance({ usage: hang, cookieKey: "k" }, { cookie: null, ip: IP }, T0, 20);
    expect(body).toEqual({ enabled: false });
  });
});
