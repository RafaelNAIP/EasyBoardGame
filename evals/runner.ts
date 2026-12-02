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
import { approve } from "./approval";
import { loadCases } from "./gabarito";
import { grade } from "./grade";
import { buildReport, formatTable, reportFileName, runCases } from "./report";

const BASE_URL = process.env.EVAL_BASE_URL ?? "http://localhost:3000";
// Baixa de propósito: evita o 429 do provedor em contas novas.
const CONCURRENCY = Number(process.env.EVAL_CONCURRENCY ?? 2);

async function main(): Promise<void> {
  const startedAt = new Date();
  // `npm run eval -- <id> …` roda só esses jogos; sem argumento, todos de manuais/.
  const { cases, knownPages } = loadCases(process.argv.slice(2));
  console.log(`Rodando ${cases.length} casos contra ${BASE_URL} (prompt ${PROMPT_VERSION})…\n`);

  const results = await runCases(
    cases,
    (c) => askBot(c.gameId, c.question, { baseUrl: BASE_URL }),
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
  console.log(`\nRelatório: ${path.relative(process.cwd(), file)}`);

  // Aprovação por jogo (A3): 100% das armadilhas, nenhuma página inventada, ≥ 90% do resto.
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
