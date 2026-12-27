/**
 * Eval runner. Usage: `npm run dev` in one terminal, then `npm run eval` in another.
 * Variables: EVAL_BASE_URL (default http://localhost:3000), EVAL_CONCURRENCY (default 2, integer ≥ 1).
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
import { askBotMeasured } from "./ask-bot";
import { approve } from "./approval";
import { loadCases } from "./gabarito";
import { parseEvalArgs, runE1Rounds, selectE1Cases } from "./e1";
import type { EvalCase } from "./types";
import { grade, type GradeOptions } from "./grade";
import {
  buildReport,
  formatPerformance,
  formatTable,
  parseConcurrency,
  reportFileName,
  runCases,
  toMetrics,
} from "./report";

const BASE_URL = process.env.EVAL_BASE_URL ?? "http://localhost:3000";
// Model and prompt variant are NOT read from this terminal: the report takes them from the
// metadata the server sends with each answer (the server may run with other variables).
const CONCURRENCY = parseConcurrency(process.env.EVAL_CONCURRENCY);

async function runRound(cases: EvalCase[], manual: (gameId: string) => GradeOptions, round?: number): Promise<boolean> {
  const startedAt = new Date();
  if (round !== undefined) console.log(`\nE1 · rodada ${round}/3`);
  console.log(`Rodando ${cases.length} casos contra ${BASE_URL}…\n`);

  const results = await runCases(
    cases,
    async (c) => {
      const r = await askBotMeasured(c.gameId, c.question, { baseUrl: BASE_URL, before: c.before });
      return {
        text: r.text,
        metrics: { ...toMetrics(r.latencyMs, r.server), model: r.model, provider: r.provider, answerStyle: r.answerStyle },
      };
    },
    (c, answer) => grade(c, answer, manual(c.gameId)),
    { concurrency: CONCURRENCY },
  );

  const report = buildReport(results, {
    // Fallbacks, only if the server sent no metadata at all.
    promptVersion: "desconhecido",
    model: "desconhecido",
    baseUrl: BASE_URL,
    startedAt,
  });
  const dir = path.join(process.cwd(), "evals", "results");
  await mkdir(dir, { recursive: true });
  const name = reportFileName(startedAt);
  const file = path.join(dir, round === undefined ? name : name.replace(".json", `-e1-rodada-${round}.json`));
  await writeFile(file, `${JSON.stringify(report, null, 2)}\n`, "utf8");

  console.log(formatTable(results));
  if (report.performance) console.log(`
${formatPerformance(report.performance)}`);
  console.log(`\nRelatório: ${path.relative(process.cwd(), file)}`);

  // Per-game approval (A3): 100% of the traps and icons, no made-up page, ≥ 90% of the rest.
  let allApproved = true;
  for (const gameId of new Set(cases.map((c) => c.gameId))) {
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
  return allApproved;
}

async function main(): Promise<void> {
  // `npm run eval -- <id> …` runs only those games; with no argument, all of manuais/.
  const { gameIds, e1 } = parseEvalArgs(process.argv.slice(2));
  const { cases, knownPages, sections } = loadCases(gameIds);
  const manual = (gameId: string): GradeOptions => ({ knownPages: knownPages[gameId], sections: sections[gameId] });
  const selected = e1 ? selectE1Cases(cases) : cases;
  const approved = e1
    ? await runE1Rounds((round) => runRound(selected, manual, round))
    : await runRound(selected, manual);
  process.exitCode = approved ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
