/**
 * Runner de evals. Uso: `npm run dev` em um terminal, depois `npm run eval` em outro.
 * Variáveis: EVAL_BASE_URL (padrão http://localhost:3000), EVAL_CONCURRENCY (padrão 2).
 *
 * Estratégia: chamar o POST /api/chat REAL (mesma rota que a UI usa). Assim o
 * eval mede o sistema inteiro (prompt + retriever + provedor + cache) e
 * continua válido quando trocarmos de provedor ou migrarmos para RAG.
 *
 * ATENÇÃO: cada execução gasta tokens de verdade.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { PROMPT_VERSION } from "../lib/core/prompt";
import { askBot } from "./ask-bot";
import { GABARITO } from "./gabarito";
import { grade } from "./grade";
import { buildReport, formatTable, reportFileName, runCases } from "./report";

const BASE_URL = process.env.EVAL_BASE_URL ?? "http://localhost:3000";
// Baixa de propósito: evita o 429 do provedor em contas novas.
const CONCURRENCY = Number(process.env.EVAL_CONCURRENCY ?? 2);

async function main(): Promise<void> {
  const startedAt = new Date();
  console.log(`Rodando ${GABARITO.length} casos contra ${BASE_URL} (prompt ${PROMPT_VERSION})…\n`);

  const results = await runCases(GABARITO, (c) => askBot(c.gameId, c.question, { baseUrl: BASE_URL }), grade, {
    concurrency: CONCURRENCY,
  });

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
  console.log(`\nRelatório: ${path.relative(process.cwd(), file)}`);
  process.exitCode = report.summary.passed === report.summary.total ? 0 : 1;
}

main().catch((err: unknown) => {
  console.error(err);
  process.exitCode = 1;
});
