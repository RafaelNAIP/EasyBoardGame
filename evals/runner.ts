/**
 * Eval runner. Usage: `npm run dev` in one terminal, then `npm run eval` in another.
 * Variables: EVAL_BASE_URL (default http://localhost:3000), EVAL_CONCURRENCY (default 2).
 * Phase R: the server's RETRIEVAL_MODE (rag | full_context) picks the mode; the report keeps
 * latency p50/p95, input tokens and cost per run, so two runs compare the modes.
 *
 * Strategy: call the REAL POST /api/chat (the same route the UI uses). That way the
 * eval measures the whole system (prompt + retriever + provider + cache) and
 * stays valid when we switch providers or move to RAG.
 *
 * WARNING: every run spends real tokens.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { promptVersion, type AnswerStyle } from "../lib/core/prompt";
import { askBotMeasured } from "./ask-bot";
import { approve } from "./approval";
import { loadCases } from "./gabarito";
import { grade } from "./grade";
import { buildReport, formatPerformance, formatTable, reportFileName, runCases, toMetrics } from "./report";

const BASE_URL = process.env.EVAL_BASE_URL ?? "http://localhost:3000";
// Phase X: the server's ANSWER_STYLE picks the variant; pass the same value here for the report.
const PROMPT_VERSION = promptVersion((process.env.ANSWER_STYLE || "control") as AnswerStyle);
// Low on purpose: avoids the provider's 429 on new accounts.
const CONCURRENCY = Number(process.env.EVAL_CONCURRENCY ?? 2);

async function main(): Promise<void> {
  const startedAt = new Date();
  // `npm run eval -- <id> …` runs only those games; with no argument, all of manuais/.
  const { cases, knownPages } = loadCases(process.argv.slice(2));
  console.log(`Rodando ${cases.length} casos contra ${BASE_URL} (prompt ${PROMPT_VERSION})…\n`);

  const results = await runCases(
    cases,
    async (c) => {
      const r = await askBotMeasured(c.gameId, c.question, { baseUrl: BASE_URL });
      return { text: r.text, metrics: toMetrics(r.latencyMs, r.server) };
    },
    (c, answer) => grade(c, answer, { knownPages: knownPages[c.gameId] }),
    { concurrency: CONCURRENCY },
  );

  const report = buildReport(results, {
    promptVersion: PROMPT_VERSION,
    model: `${process.env.LLM_MODEL ?? "desconhecido"} · effort ${process.env.LLM_EFFORT || "padrão"}`,
    baseUrl: BASE_URL,
    startedAt,
  });
  const dir = path.join(process.cwd(), "evals", "results");
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, reportFileName(startedAt));
  await writeFile(file, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(formatTable(results));
  if (report.performance) console.log(`
${formatPerformance(report.performance)}`);
  console.log(`\nRelatório: ${path.relative(process.cwd(), file)}`);

  // Per-game approval (A3): 100% of the traps, no made-up page, ≥ 90% of the rest.
  let allApproved = true;
  for (const gameId of Object.keys(knownPages)) {
    const a = approve(
      cases.filter((c) => c.gameId === gameId),
      results,
    );
    allApproved &&= a.approved;
    console.log(
      `\n${a.approved ? "✓ APROVADO" : "✗ REPROVADO"} ${gameId}: armadilhas ${a.traps.passed}/${a.traps.total}, ` +
        `respostas ${a.answers.passed}/${a.answers.total}`,
    );
    for (const r of a.reasons) console.log(`  - ${r}`);
  }
  process.exitCode = allApproved ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
