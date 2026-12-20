import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, type Container } from "@/lib/server/container";
import { PgInviteStore } from "@/lib/infra/pg-invite-store";
import { PgUsageStore } from "@/lib/infra/pg-usage-store";
import { freeKeys } from "@/lib/server/free-person";
import { runConvite, type ConviteIo } from "@/lib/server/invite-cli";
import { azulStore, sseChunks, textModel } from "../../helpers/chat";
import { migratedPostgres } from "../../helpers/pglite";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 30_000 });

// Phase G4: the whole path on a real Postgres (PGlite): create the invite with the command, open the
// link, get the cookie, ask 15 questions, hit the 16th wall, turn the invite off and fall back to the
// open test. Only the model is fake.

let current: Container;
vi.mock("@/lib/server/container", async (orig) => ({
  ...(await orig<typeof import("@/lib/server/container")>()),
  getContainer: () => current,
}));
const { POST } = await import("@/app/api/chat/route");
const { GET: FREE } = await import("@/app/api/free/route");
const { GET: LINK } = await import("@/app/convite/[code]/route");

const SECRET = "f".repeat(32);
const ENV = { FREE_API_KEY: "sk-ant-free-key-0000", FREE_TIER_SECRET: SECRET, DATABASE_URL: "postgresql://u:p@h/db" };
const ORIGIN = "https://easyboardgame.example";
const NOW = new Date("2026-12-20T15:00:00Z");

let io: ConviteIo;
let out: string[];
let invites: PgInviteStore;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { sql } = await migratedPostgres();
  invites = new PgInviteStore(sql);
  const usage = new PgUsageStore(sql, { secret: freeKeys(SECRET).counters });
  const c = buildContainer(parseEnv(ENV), azulStore());
  current = { ...c, modelFor: () => textModel("Vence quem tiver mais."), free: { ...c.free!, usage, invites } };
  out = [];
  io = { invites, usage, questions: usage, now: () => new Date(), defaultUrl: ORIGIN, qrDir: "convites", log: (l) => out.push(l), writeFile: async () => {} };
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** A browser: keeps its cookies, like a real one (a Set-Cookie with Max-Age=0 removes the cookie). */
class Browser {
  jar = new Map<string, string>();
  private take(res: Response) {
    for (const line of res.headers.getSetCookie()) {
      const [pair = "", ...attrs] = line.split("; ");
      const [name = "", value = ""] = pair.split("=");
      if (attrs.includes("Max-Age=0")) this.jar.delete(name);
      else this.jar.set(name, value);
    }
    return res;
  }
  get cookie() {
    return [...this.jar].map(([k, v]) => `${k}=${v}`).join("; ");
  }
  async open(code: string) {
    return this.take(await LINK(new Request(`${ORIGIN}/convite/${code}`, { headers: { cookie: this.cookie, "accept-language": "pt-BR" } }), { params: Promise.resolve({ code }) }));
  }
  async balance() {
    const res = this.take(await FREE(new Request(`${ORIGIN}/api/free`, { headers: { cookie: this.cookie, "x-forwarded-for": "203.0.113.9" } })));
    return res.json();
  }
  async ask() {
    const body = { gameId: "azul", messages: [{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }] };
    const res = this.take(
      await POST(
        new Request(`${ORIGIN}/api/chat`, {
          method: "POST",
          headers: { "content-type": "application/json", host: "easyboardgame.example", origin: ORIGIN, "x-forwarded-for": "203.0.113.9", cookie: this.cookie },
          body: JSON.stringify(body),
        }),
      ),
    );
    if (res.status !== 200) return { status: res.status, code: (await res.json()).code as string };
    const meta = (await sseChunks(res)).find((c) => c.type === "finish")?.messageMetadata as { free: { questionsLeft: number } };
    return { status: 200, left: meta.free.questionsLeft };
  }
}

describe("convite do começo ao fim (PGlite)", () => {
  it("criar, abrir o link, 15 perguntas, bloqueio na 16ª, desligar e voltar ao teste aberto", async () => {
    await runConvite(["criar", "Ludoteca Dado Certo", "--mostrar-nome"], io);
    const link = out.join("\n").match(/\/convite\/([A-Za-z0-9_-]{32})/)!;
    const code = link[1]!;

    const ana = new Browser();
    // Before the link: the open test (5 a day, no name).
    expect(await ana.balance()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });

    // The link: a redirect to the catalog and the invite cookie; it spends nothing.
    const opened = await ana.open(code);
    expect(opened.status).toBe(303);
    expect(opened.headers.get("location")).toBe("/pt-BR");
    expect(ana.jar.has("rb_invite")).toBe(true);
    expect(ana.cookie).not.toContain(code);
    expect(await ana.balance()).toEqual({ enabled: true, limit: 15, questionsLeft: 15, inviteName: "Ludoteca Dado Certo" });

    // 15 questions, the counter going 14, 13, ... 0.
    for (let n = 14; n >= 0; n--) expect(await ana.ask()).toEqual({ status: 200, left: n });
    // The 16th is the person's wall; the invite is still good.
    expect(await ana.ask()).toEqual({ status: 429, code: "free_person_limit" });
    expect(await ana.balance()).toMatchObject({ limit: 15, questionsLeft: 0, code: "free_person_limit", inviteName: "Ludoteca Dado Certo" });

    // The invite's month balance counted them, and the report knows.
    out.length = 0;
    await runConvite(["listar"], io);
    expect(out.join("\n")).toMatch(/15 perguntas/);

    // Another phone, same Wi-Fi (same IP), same invite: its own 15, no IP wall.
    const bia = new Browser();
    await bia.open(code);
    expect(await bia.ask()).toEqual({ status: 200, left: 14 });

    // The owner turns it off: the very next question of Bia is refused ONCE, the cookie goes away,
    // and she carries on in the open test (5 a day) instead of being stuck.
    const [inv] = await invites.list();
    await runConvite(["desligar", inv!.id], io);
    expect(await bia.ask()).toEqual({ status: 429, code: "free_invite_unavailable" });
    expect(bia.jar.has("rb_invite")).toBe(false);
    const carol = new Browser();
    await carol.open(code);
    expect(carol.jar.has("rb_invite")).toBe(false); // the link no longer works either
    expect(await carol.balance()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
    expect(await carol.ask()).toEqual({ status: 200, left: 4 });
    // Turning it back on works at once for whoever still has the cookie.
    await runConvite(["ligar", inv!.id], io);
    const dani = new Browser();
    await dani.open(code);
    expect(await dani.balance()).toMatchObject({ limit: 15, questionsLeft: 15 });
  });

  it("trocar o código: o link antigo para de abrir, mas quem já tem o cookie continua", async () => {
    await runConvite(["criar", "Loja"], io);
    const oldCode = out.join("\n").match(/\/convite\/([A-Za-z0-9_-]{32})/)![1]!;
    const ana = new Browser();
    await ana.open(oldCode);
    const [inv] = await invites.list();
    out.length = 0;
    await runConvite(["trocar", inv!.id], io);
    const newCode = out.join("\n").match(/\/convite\/([A-Za-z0-9_-]{32})/)![1]!;
    const bia = new Browser();
    expect((await bia.open(oldCode)).headers.get("location")).toBe("/pt-BR?convite=invalido");
    expect((await bia.open(newCode)).headers.get("location")).toBe("/pt-BR");
    expect((await ana.balance()).limit).toBe(15);
  });

  it("convite que vence: o cookie some e a pessoa volta ao teste aberto", async () => {
    await runConvite(["criar", "Loja", "--dias", "2"], io);
    const code = out.join("\n").match(/\/convite\/([A-Za-z0-9_-]{32})/)![1]!;
    const ana = new Browser();
    await ana.open(code);
    expect((await ana.balance()).limit).toBe(15);
    vi.setSystemTime(new Date(NOW.getTime() + 3 * 86_400_000));
    expect(await ana.balance()).toEqual({ enabled: true, limit: 5, questionsLeft: 5 });
    expect(ana.jar.has("rb_invite")).toBe(false);
  });
});
