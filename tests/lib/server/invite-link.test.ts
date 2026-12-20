import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import { freeKeys } from "@/lib/server/free-person";
import { generateInviteCode, hashInviteCode } from "@/lib/server/invite-code";
import { readInviteId } from "@/lib/server/invite-cookie";
import { azulStore } from "../../helpers/chat";
import { MemoryInviteStore } from "../../helpers/memory-invite-store";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G4: /convite/<code> trades the code for a signed cookie holding the invite's ID, then sends
// the person to the catalog. Opening it spends no question and never says WHY a code failed.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));
const { GET } = await import("@/app/convite/[code]/route");

const SECRET = "f".repeat(32);
const KEYS = freeKeys(SECRET);
const ENV = { FREE_API_KEY: "sk-ant-free-key-0000", FREE_TIER_SECRET: SECRET, DATABASE_URL: "postgresql://u:p@h/db" };
const NOW = new Date("2026-12-20T15:00:00Z");
const DAY_MS = 86_400_000;
const ID = "aaaaaaaaaaaaaaaaaaaaaa";

let invites: MemoryInviteStore;
let usage: MemoryUsageStore;
let code: string;

function useContainer(env: Record<string, string> = ENV) {
  const c = buildContainer(parseEnv(env), azulStore());
  invites = new MemoryInviteStore();
  usage = new MemoryUsageStore();
  current = { ...c, ...(c.free ? { free: { ...c.free, usage, invites } } : {}) };
}

async function seed(over: { enabled?: boolean; expiresAt?: Date } = {}) {
  code = generateInviteCode();
  await invites.create({
    id: ID,
    codeHash: hashInviteCode(code),
    groupName: "Loja Ludo",
    showName: true,
    expiresAt: over.expiresAt ?? new Date(NOW.getTime() + 30 * DAY_MS),
    createdAt: NOW,
  });
  if (over.enabled === false) await invites.setEnabled(ID, false);
  invites.calls = [];
}

const open = (c: string, headers: Record<string, string> = {}) =>
  GET(new Request(`https://easyboardgame.example/convite/${c}`, { headers }), { params: Promise.resolve({ code: c }) });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  useContainer();
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("GET /convite/<código> · código bom", () => {
  it("troca o código pelo cookie rb_invite (id assinado, nunca o código) e leva ao catálogo no idioma da pessoa", async () => {
    await seed();
    const res = await open(code, { "accept-language": "pt-BR,pt;q=0.9" });
    expect(res.status).toBe(303);
    expect(res.headers.get("location")).toBe("/pt-BR");
    const set = res.headers.get("set-cookie")!;
    expect(set).toMatch(/^rb_invite=/);
    expect(set).not.toContain(code);
    expect(readInviteId(set.split(";")[0]!, KEYS.invite)).toBe(ID);
    expect(set).toContain("HttpOnly");
    expect(set).toContain("SameSite=Lax");
    expect(set).toContain(`Max-Age=${30 * 86400}`);
  });

  it("idioma: cookie NEXT_LOCALE manda; senão o Accept-Language; senão pt-BR", async () => {
    await seed();
    expect((await open(code, { "accept-language": "en-US,en;q=0.9" })).headers.get("location")).toBe("/en");
    expect((await open(code, { "accept-language": "en", cookie: "NEXT_LOCALE=pt-BR" })).headers.get("location")).toBe("/pt-BR");
    expect((await open(code, { cookie: "NEXT_LOCALE=en" })).headers.get("location")).toBe("/en");
    expect((await open(code, { cookie: "NEXT_LOCALE=fr", "accept-language": "de" })).headers.get("location")).toBe("/pt-BR");
    expect((await open(code, { "accept-language": "fr, en;q=0.8" })).headers.get("location")).toBe("/en");
  });

  it("o cookie dura até a validade do convite quando ela é menor que 35 dias, e no máximo 35 dias", async () => {
    await seed({ expiresAt: new Date(NOW.getTime() + 3 * DAY_MS) });
    expect((await open(code)).headers.get("set-cookie")).toContain(`Max-Age=${3 * 86400}`);
    useContainer();
    await seed({ expiresAt: new Date(NOW.getTime() + 90 * DAY_MS) });
    expect((await open(code)).headers.get("set-cookie")).toContain(`Max-Age=${35 * 86400}`);
  });

  it("a resposta não é guardada, não vai para buscadores e não vaza o código por Referer", async () => {
    await seed();
    const res = await open(code);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("referrer-policy")).toBe("no-referrer");
    expect(res.headers.get("location")).not.toContain(code);
    expect(await res.text()).not.toContain(code);
  });

  it("abrir o link não gasta pergunta nem chama o modelo: o contador de uso nem é tocado", async () => {
    await seed();
    await open(code);
    expect(usage.calls).toEqual([]);
    expect(invites.calls).toEqual(["findByCodeHash"]);
  });

  it("o código nunca vai para o log", async () => {
    await seed();
    await open(code);
    useContainer();
    await seed();
    invites.fails = new Error(`falhou com ${code}`);
    await open(code);
    for (const spy of [console.error, console.info, console.warn, console.log]) {
      expect(JSON.stringify(vi.mocked(spy).mock?.calls ?? [])).not.toContain(code);
    }
  });
});

describe("GET /convite/<código> · código ruim", () => {
  const same = async (res: Response) => ({
    status: res.status,
    location: res.headers.get("location"),
    setCookie: res.headers.get("set-cookie"),
    cache: res.headers.get("cache-control"),
    ref: res.headers.get("referrer-policy"),
  });

  it("desconhecido, vencido, desligado, fora do formato, grátis desligado e banco fora: todos iguais, com aviso e sem cookie", async () => {
    const results: Awaited<ReturnType<typeof same>>[] = [];

    await seed();
    results.push(await same(await open(generateInviteCode()))); // unknown
    results.push(await same(await open("curto"))); // bad shape
    results.push(await same(await open(`${code}%0d%0aX-A:b`))); // header injection attempt

    useContainer();
    await seed({ expiresAt: new Date(NOW.getTime() - 1000) });
    results.push(await same(await open(code))); // expired

    useContainer();
    await seed({ enabled: false });
    results.push(await same(await open(code))); // off

    useContainer();
    await seed();
    invites.fails = new Error("fora do ar");
    results.push(await same(await open(code))); // db down

    useContainer({});
    results.push(await same(await open(code))); // free off

    for (const r of results) expect(r).toEqual(results[0]);
    expect(results[0]).toEqual({
      status: 303,
      location: "/pt-BR?convite=invalido",
      setCookie: null,
      cache: "no-store",
      ref: "no-referrer",
    });
  });

  it("o aviso respeita o idioma e não carrega o código", async () => {
    await seed();
    const res = await open(generateInviteCode(), { "accept-language": "en" });
    expect(res.headers.get("location")).toBe("/en?convite=invalido");
  });

  it("um cookie de convite que a pessoa já tinha não é tocado por um link ruim", async () => {
    await seed();
    const res = await open(generateInviteCode(), { cookie: "rb_invite=qualquer.coisa" });
    expect(res.headers.get("set-cookie")).toBeNull();
  });
});
