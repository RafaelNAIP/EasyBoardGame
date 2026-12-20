import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import { FREE_COOKIE_NAME } from "@/lib/server/free-person";
import { friendlyErrors } from "@/lib/llm/friendly-errors";
import { planFreeTier } from "@/lib/core/free-tier";
import { USER_KEY, azulStore, sseChunks, textModel } from "../../helpers/chat";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G2: the route end to end (without Next's server): Origin, the person's cookie, Set-Cookie,
// the free key order. The container is built for real; only the model and the counters are fakes.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));

const { POST } = await import("@/app/api/chat/route");

const FREE_KEY = "sk-ant-free-key-0000";
const T0 = Date.parse("2026-12-19T15:00:00Z");
const ORIGIN = "https://easyboardgame.example";
const ENV = { FREE_API_KEY: FREE_KEY, FREE_TIER_SECRET: "f".repeat(32), DATABASE_URL: "postgresql://u:p@h/db" };

let usage: MemoryUsageStore;
let modelFor: ReturnType<typeof vi.fn>;

function useContainer(env: Record<string, string> = ENV) {
  const c = buildContainer(parseEnv(env), azulStore());
  usage = new MemoryUsageStore();
  modelFor = vi.fn(() => textModel("Vence quem tiver mais."));
  current = { ...c, modelFor, ...(c.free ? { free: { ...c.free, usage } } : {}) };
}

beforeEach(() => {
  useContainer();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

const body = (extra: Record<string, unknown> = {}) => ({
  gameId: "azul",
  messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }],
  ...extra,
});

function post(opts: { origin?: string | null; key?: string; cookie?: string; ip?: string; body?: unknown } = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", host: "easyboardgame.example" };
  const origin = "origin" in opts ? opts.origin : ORIGIN;
  if (origin !== null && origin !== undefined) headers.origin = origin;
  if (opts.key) headers["x-llm-key"] = opts.key;
  if (opts.cookie) headers.cookie = opts.cookie;
  headers["x-forwarded-for"] = opts.ip ?? "203.0.113.9";
  return POST(new Request(`${ORIGIN}/api/chat`, { method: "POST", headers, body: JSON.stringify(opts.body ?? body()) }));
}

const cookieOf = (res: Response) => res.headers.get("set-cookie")?.split(";")[0] ?? null;
const metaOf = async (res: Response) => (await sseChunks(res)).find((c) => c.type === "finish")?.messageMetadata as Record<string, unknown>;

describe("POST /api/chat · teste grátis", () => {
  it("pedido do próprio site, sem chave → responde com a chave do grátis e entrega o cookie da pessoa", async () => {
    const res = await post();
    expect(res.status).toBe(200);
    expect(modelFor).toHaveBeenCalledWith(FREE_KEY, "claude-haiku-5-5");
    expect(cookieOf(res)).toMatch(new RegExp(`^${FREE_COOKIE_NAME}=[A-Za-z0-9_-]{22}\\.[A-Za-z0-9_-]+$`));
    expect((await metaOf(res)).free).toEqual({ questionsLeft: 4 });
  });

  it("a mesma pessoa (cookie devolvido) segue contando: 4, depois 3; sem novo Set-Cookie", async () => {
    const first = await post();
    await first.text();
    const cookie = cookieOf(first)!;
    const second = await post({ cookie });
    expect(second.headers.get("set-cookie")).toBeNull();
    expect((await metaOf(second)).free).toEqual({ questionsLeft: 3 });
  });

  it("cookie adulterado → pessoa nova (volta a 4) e um cookie novo", async () => {
    const first = await post();
    await first.text();
    const [name, value] = cookieOf(first)!.split("=") as [string, string];
    const tampered = `${name}=${value.slice(0, -2)}${value.endsWith("AA") ? "BB" : "AA"}`;
    const res = await post({ cookie: tampered });
    expect(cookieOf(res)).not.toBeNull();
    expect(cookieOf(res)).not.toBe(tampered);
    expect((await metaOf(res)).free).toEqual({ questionsLeft: 4 });
  });

  it("o IP do pedido (x-forwarded-for) é o do contador de IP", async () => {
    await (await post({ ip: "198.51.100.7" })).text();
    const reserve = usage.of("reserve")[0];
    if (reserve?.op !== "reserve") throw new Error();
    expect(reserve.counters.find((c) => c.scope === "ip")?.subject).toBe("198.51.100.7");
    expect(reserve.counters.find((c) => c.scope === "group")?.subject).toBe("open");
  });

  it("bloqueio de pessoa nova (teto do dia do site) também entrega o cookie", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
    const plan = planFreeTier({ personId: "x", ip: "203.0.113.9", invite: null }, new Date(T0), 1);
    if (!plan.ok) throw new Error("plano");
    const c = plan.counters.find((x) => x.reason === "site_day")!;
    usage.used.set(`${c.scope}|${c.subject ?? ""}|${c.period}`, c.limit);
    const res = await post();
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("free_site_day_limit");
    expect(cookieOf(res)).not.toBeNull();
  });

  it("IP que não dá para ler → 429 free_ip_unknown, e a pessoa recebe o cookie mesmo assim", async () => {
    const res = await post({ ip: "nao-e-ip" });
    expect(res.status).toBe(429);
    expect((await res.json()).code).toBe("free_ip_unknown");
    expect(cookieOf(res)).not.toBeNull();
    expect(usage.calls).toEqual([]);
  });

  it("sem Origin (app Android, curl) → 401 missing_key de hoje; nada reservado, nenhum cookie", async () => {
    const res = await post({ origin: null });
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ code: "missing_key", error: friendlyErrors(undefined).missingKey });
    expect(usage.calls).toEqual([]);
    expect(modelFor).not.toHaveBeenCalled();
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("Origin de outro site → 401 missing_key; não gasta o saldo", async () => {
    const res = await post({ origin: "https://outro.example" });
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("missing_key");
    expect(usage.calls).toEqual([]);
    expect(modelFor).not.toHaveBeenCalled();
  });

  it("grátis desligado → 401 missing_key mesmo com Origin certo (o site fica como hoje)", async () => {
    useContainer({});
    const res = await post();
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("missing_key");
    expect(modelFor).not.toHaveBeenCalled();
  });

  it("chave própria, de qualquer Origin ou sem ele: nada muda, sem cookie e sem tocar nos contadores", async () => {
    for (const origin of [ORIGIN, "https://outro.example", null]) {
      const res = await post({ origin, key: USER_KEY });
      expect(res.status).toBe(200);
      await res.text();
      expect(res.headers.get("set-cookie")).toBeNull();
    }
    expect(modelFor).toHaveBeenCalledWith(USER_KEY, "claude-haiku-5-5");
    expect(usage.calls).toEqual([]);
  });

  it("chave própria malformada nunca cai no grátis", async () => {
    const res = await post({ key: "chave com espaço" });
    expect(res.status).toBe(401);
    expect((await res.json()).code).toBe("invalid_key");
    expect(usage.calls).toEqual([]);
  });

  it("outro modelo no grátis → 400 model_needs_own_key, sem reservar", async () => {
    const res = await post({ body: body({ model: "claude-opus-5-5" }) });
    expect(res.status).toBe(400);
    expect((await res.json()).code).toBe("model_needs_own_key");
    expect(usage.calls).toEqual([]);
  });

  it("o cookie é Secure em produção e não em desenvolvimento", async () => {
    expect((await post()).headers.get("set-cookie")).not.toMatch(/Secure/);
    vi.stubEnv("NODE_ENV", "production");
    expect((await post()).headers.get("set-cookie")).toMatch(/; Secure/);
  });

  it("a chave do grátis não aparece em nada que a resposta devolve", async () => {
    const res = await post();
    const text = await res.text();
    expect(text + JSON.stringify([...res.headers])).not.toContain(FREE_KEY);
  });
});
