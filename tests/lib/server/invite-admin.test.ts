import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_SITE_URL,
  MAX_ACTIVE_INVITES,
  createInvite,
  formatUsd,
  inviteLink,
  inviteWarning,
  listInvites,
  checkNpmKeptFlags,
  parseConviteArgs,
  renewInvite,
  rotateInvite,
  setInviteEnabled,
  type InviteAdminDeps,
} from "@/lib/server/invite-admin";
import { hashInviteCode, isInviteCodeFormat } from "@/lib/server/invite-code";
import { saoPauloMonth } from "@/lib/core/free-tier";
import type { UsageCounterRef, UsageQuestionCounter } from "@/lib/core/ports";
import { MemoryInviteStore } from "../../helpers/memory-invite-store";
import { MemoryUsageStore } from "../../helpers/usage-store";

// Phase G4: the logic behind `npm run convite`. The script itself only wires arguments, the database and the files.

const NOW = new Date("2026-12-20T15:00:00Z");
const DAY_MS = 86_400_000;

let invites: MemoryInviteStore;
let usage: MemoryUsageStore;
let questions: Map<string, number>;
let deps: InviteAdminDeps;

beforeEach(() => {
  invites = new MemoryInviteStore();
  usage = new MemoryUsageStore();
  questions = new Map();
  const counter: UsageQuestionCounter = { questionsOf: async (r: UsageCounterRef) => questions.get(`${r.subject}|${r.period}`) ?? 0 };
  deps = { invites, usage, questions: counter, now: () => NOW };
});

describe("createInvite", () => {
  it("guarda só o hash, devolve o código uma vez e o link com o endereço base", async () => {
    const out = await createInvite(deps, { name: "Loja Ludo", days: 30, showName: false, baseUrl: "https://site.example" });
    expect(isInviteCodeFormat(out.code)).toBe(true);
    expect(out.link).toBe(`https://site.example/convite/${out.code}`);
    expect(await invites.findByCodeHash(hashInviteCode(out.code))).toMatchObject({ id: out.invite.id, groupName: "Loja Ludo", showName: false, enabled: true });
    expect(JSON.stringify(await invites.list())).not.toContain(out.code);
  });

  it("validade = agora + dias; show_name vem do pedido", async () => {
    const out = await createInvite(deps, { name: "Comunidade", days: 45, showName: true, baseUrl: "https://s.example" });
    expect(out.invite.expiresAt).toEqual(new Date(NOW.getTime() + 45 * DAY_MS));
    expect(out.invite.showName).toBe(true);
    expect(out.invite.createdAt).toEqual(NOW);
  });

  it("nome em branco, dias fora de 1 a 365 ou nome enorme: recusa em português", async () => {
    await expect(createInvite(deps, { name: "  ", days: 30, showName: false, baseUrl: "https://s.example" })).rejects.toThrow(/nome/i);
    for (const days of [0, -3, 1.5, 366, NaN]) {
      await expect(createInvite(deps, { name: "L", days, showName: false, baseUrl: "https://s.example" })).rejects.toThrow(/dias/i);
    }
    await expect(createInvite(deps, { name: "x".repeat(81), days: 30, showName: false, baseUrl: "https://s.example" })).rejects.toThrow(/80/);
    expect(await invites.list()).toEqual([]);
  });

  it("dois convites nunca dividem código nem id", async () => {
    const a = await createInvite(deps, { name: "A", days: 30, showName: false, baseUrl: "https://s.example" });
    const b = await createInvite(deps, { name: "B", days: 30, showName: false, baseUrl: "https://s.example" });
    expect(a.code).not.toBe(b.code);
    expect(a.invite.id).not.toBe(b.invite.id);
  });
});

describe("inviteLink", () => {
  it("junta o endereço base e o código, sem barra duplicada", () => {
    expect(inviteLink("https://s.example/", "abc")).toBe("https://s.example/convite/abc");
    expect(inviteLink("https://s.example", "abc")).toBe("https://s.example/convite/abc");
  });
  it("o padrão é o site publicado", () => {
    expect(DEFAULT_SITE_URL).toBe("https://easyboardgamevercelapp.vercel.app");
  });
  it("recusa endereço que não é http(s)", () => {
    expect(() => inviteLink("ftp://x", "a")).toThrow(/endereço/i);
    expect(() => inviteLink("", "a")).toThrow(/endereço/i);
    expect(() => inviteLink("javascript:alert(1)", "a")).toThrow(/endereço/i);
  });
});

describe("listInvites", () => {
  it("mostra nome, validade, estado, gasto do mês e perguntas, e nunca o código nem o hash", async () => {
    const a = await createInvite(deps, { name: "Loja A", days: 30, showName: true, baseUrl: "https://s.example" });
    const month = saoPauloMonth(NOW).key;
    usage.used.set(`invite|${a.invite.id}|${month}`, 123_456);
    questions.set(`${a.invite.id}|${month}`, 7);
    const rows = await listInvites(deps);
    expect(rows).toEqual([
      {
        id: a.invite.id,
        name: "Loja A",
        showName: true,
        expiresAt: a.invite.expiresAt,
        status: "ok",
        spentMicros: 123_456,
        questions: 7,
      },
    ]);
    expect(JSON.stringify(rows)).not.toContain(a.code);
    expect(JSON.stringify(rows)).not.toContain(hashInviteCode(a.code));
  });

  it("estados: ligado, desligado e vencido", async () => {
    const ok = await createInvite(deps, { name: "ok", days: 30, showName: false, baseUrl: "https://s.example" });
    const off = await createInvite(deps, { name: "off", days: 30, showName: false, baseUrl: "https://s.example" });
    const old = await createInvite(deps, { name: "old", days: 1, showName: false, baseUrl: "https://s.example" });
    await invites.setEnabled(off.invite.id, false);
    const later = { ...deps, now: () => new Date(NOW.getTime() + 2 * DAY_MS) };
    const byName = Object.fromEntries((await listInvites(later)).map((r) => [r.name, r.status]));
    expect(byName).toEqual({ ok: "ok", off: "off", old: "expired" });
    expect(ok.invite.id).not.toBe(old.invite.id);
  });

  it("sem como ler o uso (sem o segredo), gasto e perguntas vêm nulos", async () => {
    await createInvite(deps, { name: "A", days: 30, showName: false, baseUrl: "https://s.example" });
    const rows = await listInvites({ ...deps, usage: null, questions: null });
    expect(rows[0]).toMatchObject({ spentMicros: null, questions: null });
  });
});

describe("renewInvite", () => {
  it("soma os dias à validade que já vale (renovar antes do fim não encurta)", async () => {
    const a = await createInvite(deps, { name: "A", days: 10, showName: false, baseUrl: "https://s.example" });
    const out = await renewInvite(deps, a.invite.id, 30);
    expect(out.expiresAt).toEqual(new Date(NOW.getTime() + 40 * DAY_MS));
    expect((await invites.findById(a.invite.id))?.expiresAt).toEqual(out.expiresAt);
  });

  it("convite já vencido: conta a partir de agora", async () => {
    const a = await createInvite(deps, { name: "A", days: 1, showName: false, baseUrl: "https://s.example" });
    const late = { ...deps, now: () => new Date(NOW.getTime() + 20 * DAY_MS) };
    expect((await renewInvite(late, a.invite.id, 30)).expiresAt).toEqual(new Date(NOW.getTime() + 50 * DAY_MS));
  });

  it("id que não existe e dias inválidos: recusa em português", async () => {
    await expect(renewInvite(deps, "nao-existe", 30)).rejects.toThrow(/não encontrei/i);
    const a = await createInvite(deps, { name: "A", days: 1, showName: false, baseUrl: "https://s.example" });
    await expect(renewInvite(deps, a.invite.id, 0)).rejects.toThrow(/dias/i);
  });
});

describe("rotateInvite", () => {
  it("troca o código: o antigo deixa de valer, o novo vale, o id e o saldo ficam", async () => {
    const a = await createInvite(deps, { name: "A", days: 30, showName: false, baseUrl: "https://s.example" });
    const out = await rotateInvite(deps, a.invite.id, "https://s.example");
    expect(out.code).not.toBe(a.code);
    expect(out.link).toBe(`https://s.example/convite/${out.code}`);
    expect(await invites.findByCodeHash(hashInviteCode(a.code))).toBeNull();
    expect((await invites.findByCodeHash(hashInviteCode(out.code)))?.id).toBe(a.invite.id);
  });
  it("id que não existe: recusa", async () => {
    await expect(rotateInvite(deps, "nao-existe", "https://s.example")).rejects.toThrow(/não encontrei/i);
  });
});

describe("setInviteEnabled", () => {
  it("desliga e liga; id que não existe recusa", async () => {
    const a = await createInvite(deps, { name: "A", days: 30, showName: false, baseUrl: "https://s.example" });
    await setInviteEnabled(deps, a.invite.id, false);
    expect((await invites.findById(a.invite.id))?.enabled).toBe(false);
    await setInviteEnabled(deps, a.invite.id, true);
    expect((await invites.findById(a.invite.id))?.enabled).toBe(true);
    await expect(setInviteEnabled(deps, "nao-existe", false)).rejects.toThrow(/não encontrei/i);
  });
});

describe("inviteWarning", () => {
  const row = (status: "ok" | "off" | "expired") => ({ status }) as never;
  it(`avisa quando há mais de ${MAX_ACTIVE_INVITES} convites ligados e dentro da validade`, () => {
    expect(inviteWarning([row("ok"), row("ok")])).toBeNull();
    const w = inviteWarning([row("ok"), row("ok"), row("ok")])!;
    expect(w).toMatch(/3 convites ligados/);
    expect(w).toMatch(/US\$ 5/);
  });
  it("desligados e vencidos não contam", () => {
    expect(inviteWarning([row("ok"), row("ok"), row("off"), row("expired")])).toBeNull();
  });
});

describe("formatUsd", () => {
  it("dólar com vírgula e 4 casas", () => {
    expect(formatUsd(0)).toBe("US$ 0,0000");
    expect(formatUsd(123_456)).toBe("US$ 0,1235");
    expect(formatUsd(1_500_000)).toBe("US$ 1,5000");
  });
});

describe("parseConviteArgs", () => {
  it("criar com nome, dias e mostrar-nome", () => {
    expect(parseConviteArgs(["criar", "Loja do Zé", "--dias", "45", "--mostrar-nome"])).toEqual({ cmd: "criar", name: "Loja do Zé", days: 45, showName: true, url: undefined });
  });
  it("criar com padrões (30 dias, sem mostrar o nome) e --url", () => {
    expect(parseConviteArgs(["criar", "Loja", "--url", "http://localhost:3100"])).toEqual({ cmd: "criar", name: "Loja", days: 30, showName: false, url: "http://localhost:3100" });
  });
  it("renovar, trocar, desligar, ligar e listar", () => {
    expect(parseConviteArgs(["renovar", "abc", "--dias", "10"])).toEqual({ cmd: "renovar", id: "abc", days: 10 });
    expect(parseConviteArgs(["renovar", "abc"])).toEqual({ cmd: "renovar", id: "abc", days: 30 });
    expect(parseConviteArgs(["trocar", "abc"])).toEqual({ cmd: "trocar", id: "abc", url: undefined });
    expect(parseConviteArgs(["desligar", "abc"])).toEqual({ cmd: "desligar", id: "abc" });
    expect(parseConviteArgs(["ligar", "abc"])).toEqual({ cmd: "ligar", id: "abc" });
    expect(parseConviteArgs(["listar"])).toEqual({ cmd: "listar" });
  });
  it.each([
    [[], /uso/i],
    [["voar"], /comando/i],
    [["criar"], /nome/i],
    [["criar", "A", "--dias"], /dias/i],
    [["criar", "A", "--dias", "x"], /dias/i],
    [["criar", "A", "--dias", "0"], /dias/i],
    [["criar", "A", "--cor", "azul"], /opção/i],
    [["renovar"], /id/i],
    [["desligar"], /id/i],
    [["listar", "extra"], /sobrando|argumento/i],
  ])("argumentos ruins %j: erro em português", (argv, re) => {
    expect(() => parseConviteArgs(argv as string[])).toThrow(re);
  });
});

// Without "--", npm keeps the options for itself (they reach the script only as npm_config_*), so
// "--mostrar-nome" would be dropped in silence.
describe("checkNpmKeptFlags", () => {
  it.each([
    ["--mostrar-nome", { npm_config_mostrar_nome: "true" }],
    ["--dias", { npm_config_dias: "true" }],
    ["--dias", { npm_config_dias: "60" }],
    ["--url", { npm_config_url: "true" }],
  ])("o npm ficou com %s: para e mostra como escrever", (flag, env) => {
    expect(() => checkNpmKeptFlags(env)).toThrow(flag);
    expect(() => checkNpmKeptFlags(env)).toThrow("npm run convite -- criar");
  });
  it("sem opção engolida, segue", () => {
    expect(() => checkNpmKeptFlags({ npm_config_cache: "x", PATH: "y" })).not.toThrow();
  });
  it("as instruções de uso trazem o -- em todo comando com opção", () => {
    let usage = "";
    try {
      parseConviteArgs([]);
    } catch (err) {
      usage = (err as Error).message;
    }
    const withOptions = usage.split("\n").filter((l) => l.includes("[--"));
    expect(withOptions).toHaveLength(3);
    for (const line of withOptions) expect(line).toContain("npm run convite -- ");
  });
});
