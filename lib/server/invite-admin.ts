import { inviteStatus, type InviteStatus } from "../core/invite";
import { DEFAULT_INVITE_DAYS, type Invite } from "../core/invite";
import { saoPauloMonth } from "../core/free-tier";
import type { InviteStore, UsageQuestionCounter, UsageStore } from "../core/ports";
import { generateInviteCode, generateInviteId, hashInviteCode } from "./invite-code";

// No "server-only" import: scripts/convite.ts (run by tsx) uses this. All text for the owner is in Portuguese
// (the commands' output stays Portuguese-only, see CLAUDE.md).

/** The published site: the base of the links when no --url or SITE_URL says otherwise. */
export const DEFAULT_SITE_URL = "https://easyboardgamevercelapp.vercel.app";
/** The US$ 5 cap holds the open test (US$ 2) and two invites (US$ 1,50 each). */
export const MAX_ACTIVE_INVITES = 2;
const MAX_NAME = 80;
const MAX_DAYS = 365;
const DAY_MS = 86_400_000;

export interface InviteAdminDeps {
  invites: InviteStore;
  /** Reads each invite's month use. null = unknown (no FREE_TIER_SECRET): the report shows nothing for it. */
  usage: Pick<UsageStore, "read"> | null;
  questions: UsageQuestionCounter | null;
  now: () => Date;
}

function checkDays(days: number): void {
  if (!Number.isInteger(days) || days < 1 || days > MAX_DAYS) throw new Error(`Os dias precisam ser um número inteiro de 1 a ${MAX_DAYS}.`);
}

export function inviteLink(baseUrl: string, code: string): string {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new Error("O endereço do site precisa começar com http:// ou https://.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") throw new Error("O endereço do site precisa começar com http:// ou https://.");
  return `${url.origin}/convite/${code}`;
}

export interface CreatedInvite {
  invite: Invite;
  /** Shown once: only its hash is stored. */
  code: string;
  link: string;
}

export async function createInvite(
  deps: InviteAdminDeps,
  input: { name: string; days: number; showName: boolean; baseUrl: string },
): Promise<CreatedInvite> {
  const name = input.name.trim();
  if (name === "") throw new Error("Diga o nome do grupo (loja ou comunidade).");
  if (name.length > MAX_NAME) throw new Error(`O nome do grupo pode ter até ${MAX_NAME} letras.`);
  checkDays(input.days);
  const code = generateInviteCode();
  // Checked before anything is saved: a bad address must not leave an invite whose link nobody saw.
  const link = inviteLink(input.baseUrl, code);
  const now = deps.now();
  const invite = await deps.invites.create({
    id: generateInviteId(),
    codeHash: hashInviteCode(code),
    groupName: name,
    showName: input.showName,
    expiresAt: new Date(now.getTime() + input.days * DAY_MS),
    createdAt: now,
  });
  return { invite, code, link };
}

export interface InviteRow {
  id: string;
  name: string;
  showName: boolean;
  expiresAt: Date;
  status: InviteStatus;
  /** This month's spend in micro-dollars; null when the use cannot be read. */
  spentMicros: number | null;
  questions: number | null;
}

/** Every invite with its month spend and questions. Never carries the code or its hash. */
export async function listInvites(deps: InviteAdminDeps): Promise<InviteRow[]> {
  const now = deps.now();
  const period = saoPauloMonth(now).key;
  const all = await deps.invites.list();
  return Promise.all(
    all.map(async (i) => {
      const ref = { scope: "invite", subject: i.id, period };
      return {
        id: i.id,
        name: i.groupName,
        showName: i.showName,
        expiresAt: i.expiresAt,
        status: inviteStatus(i, now),
        spentMicros: deps.usage ? ((await deps.usage.read([ref]))[0] ?? 0) : null,
        questions: deps.questions ? await deps.questions.questionsOf(ref) : null,
      };
    }),
  );
}

async function mustFind(deps: InviteAdminDeps, id: string): Promise<Invite> {
  const invite = await deps.invites.findById(id);
  if (!invite) throw new Error(`Não encontrei o convite "${id}". Use "npm run convite listar" para ver os ids.`);
  return invite;
}

/** Adds days to the expiry that still holds (renewing early never shortens); an expired one counts from now. */
export async function renewInvite(deps: InviteAdminDeps, id: string, days: number): Promise<{ expiresAt: Date }> {
  checkDays(days);
  const invite = await mustFind(deps, id);
  const now = deps.now();
  const from = Math.max(now.getTime(), invite.expiresAt.getTime());
  const expiresAt = new Date(from + days * DAY_MS);
  await deps.invites.renew(id, expiresAt);
  return { expiresAt };
}

/** A new code for the same invite (same id and balance); the old code stops working at once. */
export async function rotateInvite(deps: InviteAdminDeps, id: string, baseUrl: string): Promise<{ code: string; link: string }> {
  await mustFind(deps, id);
  const code = generateInviteCode();
  const link = inviteLink(baseUrl, code);
  await deps.invites.replaceCodeHash(id, hashInviteCode(code));
  return { code, link };
}

export async function setInviteEnabled(deps: InviteAdminDeps, id: string, enabled: boolean): Promise<void> {
  await mustFind(deps, id);
  await deps.invites.setEnabled(id, enabled);
}

/** A warning when more invites are on than the monthly cap can hold; null otherwise. */
export function inviteWarning(rows: Pick<InviteRow, "status">[]): string | null {
  const on = rows.filter((r) => r.status === "ok").length;
  if (on <= MAX_ACTIVE_INVITES) return null;
  return `Atenção: há ${on} convites ligados. O teto de US$ 5 por mês só comporta o teste aberto (US$ 2) e ${MAX_ACTIVE_INVITES} convites (US$ 1,50 cada). Desligue algum ou suba o teto antes de publicar mais.`;
}

export function formatUsd(micros: number): string {
  return `US$ ${(micros / 1_000_000).toFixed(4).replace(".", ",")}`;
}

export type ConviteCommand =
  | { cmd: "criar"; name: string; days: number; showName: boolean; url: string | undefined }
  | { cmd: "listar" }
  | { cmd: "renovar"; id: string; days: number }
  | { cmd: "trocar"; id: string; url: string | undefined }
  | { cmd: "desligar"; id: string }
  | { cmd: "ligar"; id: string };

const CONVITE_USAGE = `Uso:
  npm run convite -- criar "Nome do grupo" [--dias 30] [--mostrar-nome] [--url https://...]
  npm run convite listar
  npm run convite -- renovar <id> [--dias 30]
  npm run convite -- trocar <id> [--url https://...]
  npm run convite desligar <id>
  npm run convite ligar <id>`;

/**
 * Without "--", npm takes our options for itself and the script never sees them: "--mostrar-nome" would
 * be dropped in silence. npm leaves them in npm_config_*, so stop and show the right way to write it.
 */
export function checkNpmKeptFlags(env: Record<string, string | undefined>): void {
  const kept = ["--dias", "--mostrar-nome", "--url"].filter((f) => env[`npm_config_${f.slice(2).replace("-", "_")}`] !== undefined);
  if (kept.length) throw new Error(`O npm ficou com ${kept.join(", ")} em vez de passar para o comando. Ponha "--" logo depois de "convite".\n${CONVITE_USAGE}`);
}

/** Reads the command line of `npm run convite`. Throws a message in Portuguese on anything it does not know. */
export function parseConviteArgs(argv: string[]): ConviteCommand {
  const [cmd, ...rest] = argv;
  if (!cmd) throw new Error(CONVITE_USAGE);
  const positional: string[] = [];
  const flags: { dias?: number; mostrarNome?: boolean; url?: string } = {};
  const allowed: Record<string, string[]> = {
    criar: ["--dias", "--mostrar-nome", "--url"],
    renovar: ["--dias"],
    trocar: ["--url"],
    listar: [],
    desligar: [],
    ligar: [],
  };
  if (!(cmd in allowed)) throw new Error(`Não conheço o comando "${cmd}".\n${CONVITE_USAGE}`);
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (!a.startsWith("--")) {
      positional.push(a);
      continue;
    }
    if (!allowed[cmd]!.includes(a)) throw new Error(`Opção "${a}" não existe neste comando.\n${CONVITE_USAGE}`);
    if (a === "--mostrar-nome") flags.mostrarNome = true;
    else {
      const value = rest[++i];
      if (value === undefined || value.startsWith("--")) throw new Error(`A opção ${a} precisa de um valor.`);
      if (a === "--dias") {
        const n = Number(value);
        if (!Number.isInteger(n) || n < 1 || n > MAX_DAYS) throw new Error(`Os dias precisam ser um número inteiro de 1 a ${MAX_DAYS}.`);
        flags.dias = n;
      } else flags.url = value;
    }
  }
  const days = flags.dias ?? DEFAULT_INVITE_DAYS;
  const wantOne = (what: string) => {
    if (positional.length === 0) throw new Error(`Falta ${what}.\n${CONVITE_USAGE}`);
    if (positional.length > 1) throw new Error(`Argumentos sobrando: ${positional.slice(1).join(" ")}.\n${CONVITE_USAGE}`);
    return positional[0]!;
  };
  switch (cmd) {
    case "criar":
      return { cmd, name: wantOne("o nome do grupo"), days, showName: flags.mostrarNome === true, url: flags.url };
    case "renovar":
      return { cmd, id: wantOne("o id do convite"), days };
    case "trocar":
      return { cmd, id: wantOne("o id do convite"), url: flags.url };
    case "desligar":
    case "ligar":
      return { cmd, id: wantOne("o id do convite") };
    default:
      if (positional.length) throw new Error(`Argumentos sobrando: ${positional.join(" ")}.\n${CONVITE_USAGE}`);
      return { cmd: "listar" };
  }
}
