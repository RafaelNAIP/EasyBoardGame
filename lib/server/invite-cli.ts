import {
  createInvite,
  formatUsd,
  inviteWarning,
  listInvites,
  parseConviteArgs,
  renewInvite,
  rotateInvite,
  setInviteEnabled,
  type InviteAdminDeps,
  type InviteRow,
} from "./invite-admin";
import { inviteQrSvg } from "./qr";

/** What `npm run convite` needs from the outside. The script wires the real database and disk; tests wire fakes. */
export interface ConviteIo extends InviteAdminDeps {
  /** Base address of the links when --url is not given. */
  defaultUrl: string;
  /** Folder (ignored by git) where the QR files go. */
  qrDir: string;
  log: (line: string) => void;
  writeFile: (path: string, content: string) => Promise<void>;
}

/** "ludoteca-dado-certo-abcdefgh.svg": readable, ASCII only, never a path. */
export function qrFileName(groupName: string, id: string): string {
  const slug = groupName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/g, "");
  const short = id.replace(/[^A-Za-z0-9]/g, "").slice(0, 8).toLowerCase();
  return `${slug === "" ? "convite" : slug}-${short}.svg`;
}

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric" });
const STATUS_TEXT = { ok: "ligado", off: "desligado", expired: "vencido" } as const;

function describeRow(r: InviteRow): string {
  const use =
    r.spentMicros === null || r.questions === null
      ? "gasto indisponível (falta FREE_TIER_SECRET)"
      : `gasto do mês ${formatUsd(r.spentMicros)}, ${r.questions} ${r.questions === 1 ? "pergunta" : "perguntas"}`;
  return `  ${r.name} · id ${r.id}\n    ${STATUS_TEXT[r.status]}, vale até ${dateFormat.format(r.expiresAt)}${r.showName ? ", mostra o nome na tela" : ""}\n    ${use}`;
}

async function saveQr(io: ConviteIo, groupName: string, id: string, link: string): Promise<void> {
  const path = `${io.qrDir}/${qrFileName(groupName, id)}`;
  await io.writeFile(path, inviteQrSvg(link));
  io.log(`QR code (SVG, 10 cm, pronto para imprimir): ${path}`);
}

async function warn(io: ConviteIo): Promise<void> {
  const warning = inviteWarning(await listInvites(io));
  if (warning) io.log(`\n${warning}`);
}

/** Runs one `npm run convite` command. Throws a message in Portuguese on a bad command or id. */
export async function runConvite(argv: string[], io: ConviteIo): Promise<void> {
  const cmd = parseConviteArgs(argv);
  switch (cmd.cmd) {
    case "criar": {
      const made = await createInvite(io, { name: cmd.name, days: cmd.days, showName: cmd.showName, baseUrl: cmd.url ?? io.defaultUrl });
      io.log(`Convite criado: ${made.invite.groupName} (id ${made.invite.id})`);
      io.log(`Vale até ${dateFormat.format(made.invite.expiresAt)}${made.invite.showName ? ". O nome aparece na tela." : ". O nome não aparece na tela."}`);
      io.log(`Link: ${made.link}`);
      io.log("O código só aparece agora: não fica guardado em lugar nenhum. Para ver um link de novo, use \"trocar\".");
      await saveQr(io, made.invite.groupName, made.invite.id, made.link);
      await warn(io);
      return;
    }
    case "listar": {
      const rows = await listInvites(io);
      if (rows.length === 0) io.log("Nenhum convite ainda. Crie um com: npm run convite criar \"Nome do grupo\"");
      for (const r of rows) io.log(describeRow(r));
      await warn(io);
      return;
    }
    case "renovar": {
      const { expiresAt } = await renewInvite(io, cmd.id, cmd.days);
      io.log(`Convite renovado: agora vale até ${dateFormat.format(expiresAt)}.`);
      return;
    }
    case "trocar": {
      const found = (await io.invites.findById(cmd.id)) ?? undefined;
      const out = await rotateInvite(io, cmd.id, cmd.url ?? io.defaultUrl);
      io.log(`Código trocado. O link antigo não vale mais; use este:`);
      io.log(`Link: ${out.link}`);
      io.log("O código só aparece agora.");
      await saveQr(io, found?.groupName ?? "convite", cmd.id, out.link);
      return;
    }
    case "desligar":
      await setInviteEnabled(io, cmd.id, false);
      io.log("Convite desligado: já não vale em nenhum aparelho, na próxima pergunta.");
      return;
    case "ligar":
      await setInviteEnabled(io, cmd.id, true);
      io.log("Convite ligado.");
      await warn(io);
      return;
  }
}
