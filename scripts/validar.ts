/**
 * npm run validar [id ...] [--publicar]
 * Checks the meta.json, clean.md and optional outros-nomes.json of every game in manuais/ (or only the given ids),
 * without spending tokens. Exits with code 1 if any game has an error.
 * --publicar: Pull Request rules (publisher and license required, "local" license rejected).
 * This is what GitHub Actions runs.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { lintManual, type LintReport } from "../lib/core/manual-lint";
import { MANUAL_FILES } from "../lib/core/ports";

const ROOT = path.resolve(process.env.MANUALS_DIR ?? "manuais");
// Cost of writing the manual to the cache, per million tokens (docs/LIMITES.md, 2026-11).
const CACHE_WRITE_USD_PER_MTOK = { "Haiku 5.5": 0.125, "Sonnet 5.5": 2.5, "Opus 5.5": 5 };

function gameDirs(): string[] {
  return readdirSync(ROOT).filter((d) => statSync(path.join(ROOT, d)).isDirectory());
}

function validate(id: string): LintReport | string {
  const dir = path.join(ROOT, id);
  if (!existsSync(dir)) return `pasta manuais/${id} não existe`;
  for (const file of ["meta.json", "clean.md"]) {
    if (!existsSync(path.join(dir, file))) return `falta manuais/${id}/${file}`;
  }
  const otherNamesFile = path.join(dir, MANUAL_FILES.otherNames);
  return lintManual({
    dir: id,
    metaJson: readFileSync(path.join(dir, "meta.json"), "utf8"),
    cleanMd: readFileSync(path.join(dir, "clean.md"), "utf8"),
    ...(existsSync(otherNamesFile) && { otherNamesJson: readFileSync(otherNamesFile, "utf8") }),
    publishing,
  });
}

function print(id: string, result: LintReport | string): boolean {
  if (typeof result === "string") {
    console.log(`\n✗ ${id}: ${result}`);
    return false;
  }
  const errors = result.issues.filter((i) => i.level === "error").length;
  const warnings = result.issues.length - errors;
  console.log(`\n${result.ok ? "✓" : "✗"} ${id}: ${errors} erro(s), ${warnings} aviso(s)`);
  for (const i of result.issues) {
    const where = i.line ? `linha ${i.line}: ` : "";
    console.log(`  ${i.level === "error" ? "ERRO " : "aviso"} ${where}${i.message}  [${i.code}]`);
  }
  const { glossaryEntries, pages, tokensEstimate } = result.stats;
  const cost = Object.entries(CACHE_WRITE_USD_PER_MTOK)
    .map(([model, usd]) => `${model} US$ ${((tokensEstimate * usd) / 1e6).toFixed(3)}`)
    .join(" · ");
  console.log(
    `  ${glossaryEntries} ícone(s) no glossário · ${pages.length} página(s) · ~${tokensEstimate.toLocaleString("pt-BR")} tokens`,
  );
  console.log(`  escrita do cache por pergunta "fria": ${cost}`);
  return result.ok;
}

const args = process.argv.slice(2);
const publishing = args.includes("--publicar");
const unknown = args.filter((a) => a.startsWith("-") && a !== "--publicar");
if (unknown.length > 0) {
  console.error(`Opção desconhecida: ${unknown.join(", ")}. Uso: npm run validar [id ...] [--publicar]`);
  process.exit(2);
}
const ids = args.filter((a) => !a.startsWith("-"));
const targets = ids.length > 0 ? ids : gameDirs();
if (publishing) console.log("Modo de publicação: editora e licença obrigatórias.");
const allOk = targets.map((id) => print(id, validate(id))).every(Boolean);
console.log(allOk ? "\nTudo certo." : "\nCorrija os erros acima antes de publicar o jogo.");
process.exit(allOk ? 0 : 1);
