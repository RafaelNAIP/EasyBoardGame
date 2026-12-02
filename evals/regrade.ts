/**
 * Recorrige uma rodada salva com o `grade()` e o gabarito atuais, SEM gastar tokens.
 * Útil depois de ajustar a correção ou o gabarito, para ver o efeito nas respostas reais.
 *
 * Uso: `npm run eval:regrade` (rodada mais recente) ou
 *      `npm run eval:regrade -- evals/results/<arquivo>.json`
 * Só imprime; não altera o relatório original.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { loadCases } from "./gabarito";
import { grade } from "./grade";
import { formatTable, regradeResults, type Report } from "./report";

const RESULTS_DIR = path.join(process.cwd(), "evals", "results");

async function latestReport(): Promise<string> {
  // Nomes são datas ISO: a ordem alfabética é a cronológica.
  const files = (await readdir(RESULTS_DIR)).filter((f) => f.endsWith(".json")).sort();
  const last = files.at(-1);
  if (!last) throw new Error(`Nenhum relatório em ${path.relative(process.cwd(), RESULTS_DIR)}. Rode \`npm run eval\` antes.`);
  return path.join(RESULTS_DIR, last);
}

async function main(): Promise<void> {
  const file = process.argv[2] ? path.resolve(process.argv[2]) : await latestReport();
  const report = JSON.parse(await readFile(file, "utf8")) as Report;

  console.log(`Recorrigindo ${path.relative(process.cwd(), file)} (rodada de ${report.startedAt}, prompt ${report.promptVersion})…\n`);
  const { cases, knownPages } = loadCases();
  const results = regradeResults(report.results, cases, (c, answer) =>
    grade(c, answer, { knownPages: knownPages[c.gameId] }),
  );
  console.log(formatTable(results));
  process.exitCode = results.every((r) => r.passed) ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
