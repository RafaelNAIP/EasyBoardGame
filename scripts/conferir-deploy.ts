/**
 * `npm run conferir-deploy`: lists what `vercel deploy` would upload (per .vercelignore) and
 * fails if a forbidden file (key, .env, eval result) would go up. Run it before `vercel --prod`.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { checkUploads, isUploaded, parseVercelignore } from "./deploy-files";

const root = process.cwd();
const rules = parseVercelignore(readFileSync(join(root, ".vercelignore"), "utf8"));

// Walks only folders that survive the allowlist (node_modules, .git and .next are never entered).
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = dir ? `${dir}/${entry.name}` : entry.name;
    if (!isUploaded(path, rules)) continue;
    if (entry.isDirectory()) out.push(...walk(path));
    else out.push(path);
  }
  return out;
}

const files = walk("");
const problems = checkUploads(files);
const games = files
  .filter((f) => /^manuais\/[^/]+\/meta\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(root, f), "utf8")) as { id: string; license?: string });

console.log(`${files.length} arquivos vão para a Vercel.`);
console.log("\nJogos publicados:");
for (const g of games) {
  const note = g.license === "local" ? "  ← sem licença livre (direitos da editora)" : "";
  console.log(`  - ${g.id} (${g.license ?? "sem licença declarada"})${note}`);
}

if (problems.length > 0) {
  console.error("\n✗ Arquivos que não podem subir:");
  for (const p of problems) console.error(`  - ${p.path}: ${p.reason}`);
  console.error("\nAjuste o .vercelignore antes do deploy.");
  process.exit(1);
}
console.log("\n✓ Nada proibido na lista. Pode rodar: vercel --prod");
