import type { Approval } from "./approval";
import type { EvalCase, EvalResult } from "./types";

export interface ReviewInput {
  gameId: string;
  gameName: string;
  manualVersion: string;
  date: Date;
  /** Model and effort of the server that answered. */
  model: string;
  promptVersion: string;
  lint: { warnings: number; pages: number; tokensEstimate: number };
  cases: EvalCase[];
  results: EvalResult[];
  approval: Approval;
}

const MAX_ANSWER_CHARS = 600;

/** Review report (A4) in Markdown, to attach to the game's Pull Request. */
export function formatReviewMarkdown(input: ReviewInput): string {
  const { approval: a } = input;
  const byId = new Map(input.results.map((r) => [r.caseId, r]));
  const outcome = (c: EvalCase): EvalResult =>
    byId.get(c.id) ?? { caseId: c.id, passed: false, answer: "", failures: ["sem resultado"] };

  const out: string[] = [
    `# Revisão: ${input.gameName} (\`${input.gameId}\`)`,
    "",
    a.approved ? "**Resultado: ✅ APROVADO**" : "**Resultado: ❌ REPROVADO**",
    "",
  ];
  if (!a.approved) {
    out.push("Motivos:", "", ...a.reasons.map((r) => `- ${r}`), "");
  }

  out.push(
    `- Armadilhas: ${a.traps.passed}/${a.traps.total}`,
    `- Perguntas com resposta: ${a.answers.passed}/${a.answers.total}`,
    `- Páginas inventadas: ${a.invalidPages.length > 0 ? a.invalidPages.join(", ") : "nenhuma"}`,
    "",
    "## Rodada",
    "",
    `- Data: ${input.date.toISOString().slice(0, 10)}`,
    `- Modelo: ${input.model}`,
    `- Prompt: ${input.promptVersion}`,
    `- Manual: ${input.manualVersion}, ${input.lint.pages} páginas, ~${input.lint.tokensEstimate.toLocaleString("pt-BR")} tokens, ${input.lint.warnings} aviso(s) do validador`,
    "",
    "## Perguntas",
    "",
    ...input.cases.map((c) => `- ${outcome(c).passed ? "✓" : "✗"} \`${c.id}\`: ${c.question}`),
    "",
    "## Falhas",
    "",
  );

  const failed = input.cases.filter((c) => !outcome(c).passed);
  if (failed.length === 0) out.push("Nenhuma falha.", "");
  for (const c of failed) {
    const r = outcome(c);
    out.push(
      `### \`${c.id}\``,
      "",
      ...(c.before ?? []).flatMap((t) => [`**Antes:** ${t.question}`, ""]),
      `**Pergunta:** ${c.question}`,
      "",
      `**Motivo:** ${r.failures.join("; ")}`,
      "",
      quote(r.answer),
      "",
    );
  }
  return `${out.join("\n").trimEnd()}\n`;
}

function quote(answer: string): string {
  if (answer.trim() === "") return "> (sem resposta)";
  const text = answer.length > MAX_ANSWER_CHARS ? `${answer.slice(0, MAX_ANSWER_CHARS)}…` : answer;
  return text
    .split("\n")
    .map((l) => `> ${l}`)
    .join("\n");
}
