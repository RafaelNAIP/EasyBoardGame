/**
 * Regrades a saved run with the current `grade()` and gabarito, WITHOUT spending tokens.
 * Useful after tweaking the grading or the gabarito, to see the effect on real answers.
 *
 * Usage: `npm run eval:regrade` (most recent run) or
 *      `npm run eval:regrade -- evals/results/<file>.json`
 * Only prints; doesn't change the original report.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { loadCases } from "./gabarito";
import { grade } from "./grade";
import { formatTable, regradeResults, type Report } from "./report";

const RESULTS_DIR = path.join(process.cwd(), "evals", "results");

async function latestReport(): Promise<string> {
  // Names are ISO dates: alphabetical order is chronological order.
  const files = (await readdir(RESULTS_DIR)).filter((f) => f.endsWith(".json")).sort();
  const last = files.at(-1);
  if (!last) throw new Error(`Nenhum relatório em ${path.relative(process.cwd(), RESULTS_DIR)}. Rode \`npm run eval\` antes.`);
  return path.join(RESULTS_DIR, last);
}

async function main(): Promise<void> {
  const file = process.argv[2] ? path.resolve(process.argv[2]) : await latestReport();
  const report = JSON.parse(await readFile(file, "utf8")) as Report;

  console.log(`Recorrigindo ${path.relative(process.cwd(), file)} (rodada de ${report.startedAt}, prompt ${report.promptVersion})…\n`);
  const { cases, knownPages, sections } = loadCases();
  const results = regradeResults(report.results, cases, (c, answer) =>
    grade(c, answer, { knownPages: knownPages[c.gameId], sections: sections[c.gameId] }),
  );
  console.log(formatTable(results));
  process.exitCode = results.every((r) => r.passed) ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
