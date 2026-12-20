import { beforeEach, describe, expect, it, vi } from "vitest";
import jsQR from "jsqr";
import { PgInviteStore } from "@/lib/infra/pg-invite-store";
import { PgUsageStore } from "@/lib/infra/pg-usage-store";
import { qrFileName, runConvite, type ConviteIo } from "@/lib/server/invite-cli";
import { hashInviteCode } from "@/lib/server/invite-code";
import type { SqlClient } from "@/lib/infra/db/sql";
import { migratedPostgres } from "../../helpers/pglite";

vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

// Phase G4: `npm run convite` end to end on a real Postgres (PGlite): what it prints, the files it writes
// and what it leaves in the database. Never touches Neon.

const NOW = new Date("2026-12-20T15:00:00Z");
let sql: SqlClient;
let out: string[];
let files: Map<string, string>;
let io: ConviteIo;

beforeEach(async () => {
  ({ sql } = await migratedPostgres());
  out = [];
  files = new Map();
  const usage = new PgUsageStore(sql, { secret: "segredo-de-teste", now: () => NOW.getTime() });
  io = {
    invites: new PgInviteStore(sql),
    usage,
    questions: usage,
    now: () => NOW,
    defaultUrl: "https://site.example",
    qrDir: "convites",
    log: (line) => out.push(line),
    writeFile: async (path, content) => void files.set(path, content),
  };
});

const text = () => out.join("\n");

function decodeSvg(svg: string): string | null {
  const size = Number(svg.match(/viewBox="0 0 (\d+) /)![1]);
  const scale = 8;
  const px = size * scale;
  const data = new Uint8ClampedArray(px * px * 4).fill(255);
  for (const m of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    for (let y = Number(m[2]) * scale; y < (Number(m[2]) + 1) * scale; y++)
      for (let x = Number(m[1]) * scale; x < (Number(m[1]) + 1) * scale; x++) {
        const i = (y * px + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 0;
      }
  }
  return jsQR(data, px, px)?.data ?? null;
}

describe("qrFileName", () => {
  it("nome sem acento, minúsculo, com o começo do id", () => {
    expect(qrFileName("Ludoteca Dado Certo!", "AbCdEfGhIjKlMnOpQrStUv")).toBe("ludoteca-dado-certo-abcdefgh.svg");
    expect(qrFileName("Café & Jogos ção", "AbCdEfGhIjKlMnOpQrStUv")).toBe("cafe-jogos-cao-abcdefgh.svg");
  });
  it("nome só de símbolos ou enorme não quebra o nome do arquivo", () => {
    expect(qrFileName("🎲🎲", "AbCdEfGhIjKlMnOpQrStUv")).toBe("convite-abcdefgh.svg");
    expect(qrFileName("a".repeat(200), "AbCdEfGhIjKlMnOpQrStUv").length).toBeLessThan(60);
    expect(qrFileName("../../etc/passwd", "AbCdEfGhIjKlMnOpQrStUv")).not.toMatch(/[./\\]{2}|\//);
  });
});

describe("npm run convite · caminho completo (PGlite)", () => {
  it("criar: mostra o link e o id, grava o QR que abre o link certo e guarda só o hash", async () => {
    await runConvite(["criar", "Ludoteca Dado Certo", "--mostrar-nome", "--dias", "20"], io);
    const link = text().match(/https:\/\/site\.example\/convite\/([A-Za-z0-9_-]{32})/)!;
    expect(link).not.toBeNull();
    const code = link[1]!;
    expect(text()).toContain("Convite criado");
    expect(text()).toContain("só aparece agora");
    const [stored] = await new PgInviteStore(sql).list();
    expect(stored).toMatchObject({ groupName: "Ludoteca Dado Certo", showName: true, enabled: true });
    expect(stored!.expiresAt).toEqual(new Date(NOW.getTime() + 20 * 86_400_000));
    expect(text()).toContain(stored!.id);
    expect(await sql.query("select code_hash from invites")).toEqual([{ code_hash: hashInviteCode(code) }]);
    expect(JSON.stringify(await sql.query("select * from invites"))).not.toContain(code);
    // The QR file: where it goes, and that it opens the link that was printed.
    expect([...files.keys()]).toEqual([`convites/${qrFileName("Ludoteca Dado Certo", stored!.id)}`]);
    expect(decodeSvg([...files.values()][0]!)).toBe(link[0]);
  });

  it("criar com --url usa o endereço pedido, também no QR", async () => {
    await runConvite(["criar", "Local", "--url", "http://localhost:3100"], io);
    const link = text().match(/http:\/\/localhost:3100\/convite\/[A-Za-z0-9_-]{32}/)![0];
    expect(decodeSvg([...files.values()][0]!)).toBe(link);
  });

  it("listar: nome, validade, ligado ou não, gasto e perguntas, sem código nem hash", async () => {
    await runConvite(["criar", "Loja A", "--mostrar-nome"], io);
    const code = text().match(/convite\/([A-Za-z0-9_-]{32})/)![1]!;
    const [inv] = await new PgInviteStore(sql).list();
    // Two real questions on this invite, through the real store.
    const usage = io.usage as PgUsageStore;
    const counter = (subject: string, scope: string, money: boolean) => ({
      scope, subject, period: scope === "invite" ? "m:2026-12" : "d:2026-12-20", periodEnd: new Date("2027-01-01T03:00:00Z"), limit: 10_000_000, amount: money ? 500 : 1, money,
    });
    for (const p of ["p1", "p2"]) await usage.reserve([counter(p, "person", false), counter(inv!.id, "invite", true)]);
    out.length = 0;
    await runConvite(["listar"], io);
    const t = text();
    expect(t).toContain("Loja A");
    expect(t).toContain(inv!.id);
    expect(t).toContain("ligado");
    expect(t).toContain("US$ 0,0010");
    expect(t).toMatch(/2 perguntas/);
    expect(t).toContain("19/01/2027");
    expect(t).not.toContain(code);
    expect(t).not.toContain(hashInviteCode(code));
  });

  it("listar sem convites diz isso", async () => {
    await runConvite(["listar"], io);
    expect(text()).toMatch(/nenhum convite/i);
  });

  it("desligar e ligar mudam o banco e dizem o que fizeram", async () => {
    await runConvite(["criar", "Loja A"], io);
    const [inv] = await new PgInviteStore(sql).list();
    out.length = 0;
    await runConvite(["desligar", inv!.id], io);
    expect(text()).toMatch(/desligado/i);
    expect((await new PgInviteStore(sql).findById(inv!.id))?.enabled).toBe(false);
    await runConvite(["listar"], io);
    expect(text()).toMatch(/desligado/);
    await runConvite(["ligar", inv!.id], io);
    expect((await new PgInviteStore(sql).findById(inv!.id))?.enabled).toBe(true);
  });

  it("renovar mostra a nova validade", async () => {
    await runConvite(["criar", "Loja A", "--dias", "10"], io);
    const [inv] = await new PgInviteStore(sql).list();
    out.length = 0;
    await runConvite(["renovar", inv!.id, "--dias", "5"], io);
    expect(text()).toContain("04/01/2027");
    expect((await new PgInviteStore(sql).findById(inv!.id))?.expiresAt).toEqual(new Date(NOW.getTime() + 15 * 86_400_000));
  });

  it("trocar: código novo, link novo, QR novo que abre o link novo; o código antigo para de achar o convite", async () => {
    await runConvite(["criar", "Loja A"], io);
    const oldCode = text().match(/convite\/([A-Za-z0-9_-]{32})/)![1]!;
    const [inv] = await new PgInviteStore(sql).list();
    out.length = 0;
    files.clear();
    await runConvite(["trocar", inv!.id], io);
    const link = text().match(/https:\/\/site\.example\/convite\/([A-Za-z0-9_-]{32})/)!;
    expect(link[1]).not.toBe(oldCode);
    expect(decodeSvg([...files.values()][0]!)).toBe(link[0]);
    const store = new PgInviteStore(sql);
    expect(await store.findByCodeHash(hashInviteCode(oldCode))).toBeNull();
    expect((await store.findByCodeHash(hashInviteCode(link[1]!)))?.id).toBe(inv!.id);
    expect(text()).toMatch(/antigo.*não vale mais/is);
  });

  it("avisa quando passa de 2 convites ligados (criar e listar)", async () => {
    for (const n of ["A", "B"]) await runConvite(["criar", n], io);
    expect(text()).not.toMatch(/Atenção/);
    out.length = 0;
    await runConvite(["criar", "C"], io);
    expect(text()).toMatch(/Atenção: há 3 convites ligados/);
    out.length = 0;
    await runConvite(["listar"], io);
    expect(text()).toMatch(/Atenção: há 3 convites ligados/);
  });

  it("id que não existe e argumentos ruins viram erro em português, sem tocar no banco", async () => {
    await expect(runConvite(["desligar", "nao-existe"], io)).rejects.toThrow(/não encontrei/i);
    await expect(runConvite(["criar"], io)).rejects.toThrow(/nome/i);
    await expect(runConvite(["criar", "A", "--url", "ftp://x"], io)).rejects.toThrow(/endereço/i);
    expect(await new PgInviteStore(sql).list()).toEqual([]);
    expect(files.size).toBe(0);
  });

  it("sem como ler o uso, o listar diz que o gasto não está disponível, sem quebrar", async () => {
    await runConvite(["criar", "Loja A"], io);
    out.length = 0;
    await runConvite(["listar"], { ...io, usage: null, questions: null });
    expect(text()).toMatch(/gasto indisponível/i);
  });
});
