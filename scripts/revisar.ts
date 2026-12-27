/**
 * npm run revisar <id> [--sim]
 * Review of a game before the Pull Request (A4):
 *   1. validates the manual (same as `npm run validar`), at no cost;
 *   2. shows how many questions it will ask and the estimated cost, and asks for confirmation;
 *   3. asks the standard questions and the gabarito.json ones to the local chat (`npm run dev` running);
 *   4. writes the Markdown report to attach to the PR. Exits with code 1 if it fails.
 * The cost comes out of the local server key (ANTHROPIC_API_KEY from .env.local, with
 * ALLOW_SERVER_KEY=true). Variables: EVAL_BASE_URL (default http://localhost:3000), EVAL_CONCURRENCY.
 */
import { existsSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { lintManual } from "../lib/core/manual-lint";
import { MANUAL_FILES } from "../lib/core/ports";
import { GameMetaSchema } from "../lib/core/schemas";
import { PROMPT_VERSION } from "../lib/core/prompt";
import { askBot } from "../evals/ask-bot";
import { approve } from "../evals/approval";
import { loadCases } from "../evals/gabarito";
import { grade } from "../evals/grade";
import { formatTable, parseConcurrency, reportFileName, runCases } from "../evals/report";
import { parseReviewArgs, ReviewUsageError } from "../evals/review-args";
import { estimateReviewCost, formatUsd, MODEL_PRICES } from "../evals/review-cost";
import { formatReviewMarkdown } from "../evals/review-report";

const ROOT = path.resolve(process.env.MANUALS_DIR ?? "manuais");
const BASE_URL = process.env.EVAL_BASE_URL ?? "http://localhost:3000";
const CONCURRENCY = parseConcurrency(process.env.EVAL_CONCURRENCY);

// Same variables `npm run dev` reads, only to learn the server's model (defaults from lib/env.ts).
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const MODEL = process.env.LLM_MODEL || "claude-haiku-5-5";
const EFFORT = process.env.LLM_EFFORT || "low";

async function main(): Promise<number> {
  let args;
  try {
    args = parseReviewArgs(process.argv.slice(2));
  } catch (err) {
    if (err instanceof ReviewUsageError) {
      console.error(err.message);
      return 2;
    }
    throw err;
  }
  const { gameId, yes, english = false } = args;
  const dir = path.join(ROOT, gameId);

  // 1. Validator: no tokens.
  for (const file of ["meta.json", "clean.md"]) {
    if (!existsSync(path.join(dir, file))) {
      console.error(`✗ falta manuais/${gameId}/${file}`);
      return 1;
    }
  }
  const metaJson = readFileSync(path.join(dir, "meta.json"), "utf8");
  const otherNamesFile = path.join(dir, MANUAL_FILES.otherNames);
  const lintInput = {
    dir: gameId,
    metaJson,
    cleanMd: readFileSync(path.join(dir, "clean.md"), "utf8"),
    ...(existsSync(otherNamesFile) && { otherNamesJson: readFileSync(otherNamesFile, "utf8") }),
  };
  const lint = lintManual(lintInput);
  const errors = lint.issues.filter((i) => i.level === "error");
  if (!lint.ok) {
    console.error(`✗ O manual não passa no validador (${errors.length} erro(s)). Rode: npm run validar ${gameId}`);
    return 1;
  }
  const warnings = lint.issues.length - errors.length;
  console.log(`✓ Validador: 0 erros, ${warnings} aviso(s).`);
  // Only warns: the review also works for local games. GitHub Actions blocks it on the PR.
  const forPr = lintManual({ ...lintInput, publishing: true });
  for (const i of forPr.issues.filter((x) => x.code.startsWith("meta_") && x.level === "error")) {
    console.log(`  ! Para o Pull Request: ${i.message}`);
  }

  const { cases, knownPages, sections } = loadCases([gameId], ROOT, english);
  const meta = GameMetaSchema.parse(JSON.parse(metaJson));
  const tokens = lint.stats.tokensEstimate;

  // 2. Estimated cost and confirmation.
  console.log(`\n${cases.length} perguntas para ${meta.name} (~${tokens.toLocaleString("pt-BR")} tokens de manual).`);
  console.log("Custo estimado por modelo:");
  for (const [model, price] of Object.entries(MODEL_PRICES)) {
    const mark = model === MODEL ? "  ← o seu servidor" : "";
    console.log(`  ${model}: ${formatUsd(estimateReviewCost(tokens, cases, price))}${mark}`);
  }
  if (!(MODEL in MODEL_PRICES)) console.log(`  (o seu servidor usa ${MODEL}, sem preço na tabela)`);

  try {
    await fetch(BASE_URL, { method: "HEAD" });
  } catch {
    console.error(`\n✗ Não achei o site em ${BASE_URL}. Rode "npm run dev" em outro terminal e tente de novo.`);
    return 1;
  }

  if (!yes) {
    if (!process.stdin.isTTY) {
      console.error('\nSem terminal para confirmar. Rode com "--sim" para aceitar o gasto.');
      return 1;
    }
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = (await rl.question("\nGastar isso da chave do seu .env.local? (s/N) ")).trim().toLowerCase();
    rl.close();
    if (answer !== "s" && answer !== "sim") {
      console.log("Cancelado. Nada foi gasto.");
      return 1;
    }
  }

  // 3. Perguntas.
  const startedAt = new Date();
  console.log(`\nPerguntando a ${BASE_URL}…\n`);
  const results = await runCases(
    cases,
    (c) => askBot(c.gameId, c.question, { baseUrl: BASE_URL, before: c.before }),
    (c, answer) => grade(c, answer, { knownPages: knownPages[gameId], sections: sections[gameId] }),
    { concurrency: CONCURRENCY },
  );
  console.log(formatTable(results));

  // 4. Report.
  const approval = approve(cases, results);
  const markdown = formatReviewMarkdown({
    gameId,
    gameName: meta.name,
    manualVersion: meta.manualVersion,
    date: startedAt,
    model: `${MODEL} · effort ${EFFORT}`,
    promptVersion: PROMPT_VERSION,
    lint: { warnings, pages: lint.stats.pages.length, tokensEstimate: tokens },
    cases,
    results,
    approval,
  });
  const outDir = path.join(process.cwd(), "evals", "results");
  await mkdir(outDir, { recursive: true });
  const file = path.join(outDir, `revisao-${gameId}-${reportFileName(startedAt).replace(/\.json$/, ".md")}`);
  await writeFile(file, markdown, "utf8");

  console.log(`\n${approval.approved ? "✓ APROVADO" : "✗ REPROVADO"} ${gameId}`);
  for (const r of approval.reasons) console.log(`  - ${r}`);
  console.log(`\nRelatório para o Pull Request: ${path.relative(process.cwd(), file)}`);
  return approval.approved ? 0 : 1;
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  },
);
