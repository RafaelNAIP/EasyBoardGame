import { NOT_FOUND_ANSWER } from "../lib/core/prompt";
import { parseCitations } from "../lib/ui/citations";
import type { EvalCase, EvalResult } from "./types";

/**
 * Corrige uma resposta contra o gabarito (checagens determinísticas, sem LLM).
 * - not_found: a resposta tem que COMEÇAR com a frase exata (inventar antes dela é alucinação).
 * - answer: não pode começar com "não encontrei" (recusa); termos obrigatórios/proibidos sem diferenciar
 *   maiúsculas; a seção/página esperada tem que aparecer dentro de um `(Fonte: …)`.
 * TODO (v2): grader LLM para o modo "ensino" (ordem dos passos, completude).
 */
export function grade(c: EvalCase, answer: string): EvalResult {
  const failures: string[] = [];
  const lower = answer.toLowerCase();
  // Início da resposta sem espaços e negrito/itálico ("**Não encontrei…**").
  const head = answer.replace(/^[\s*_]+/, "");

  if (c.expect === "not_found") {
    if (!head.startsWith(NOT_FOUND_ANSWER)) {
      failures.push(`esperava "${NOT_FOUND_ANSWER}" no início da resposta`);
    }
  } else {
    // Só reprova a recusa da pergunta (frase no início). A frase mais adiante aponta lacunas
    // do manual (ex.: seção "Detalhes" do modo ensino), o que é comportamento desejado.
    if (head.toLowerCase().startsWith(NOT_FOUND_ANSWER.toLowerCase())) {
      failures.push(`respondeu "${NOT_FOUND_ANSWER}" para uma regra que existe no manual`);
    }
    for (const term of c.mustInclude ?? []) {
      if (!lower.includes(term.toLowerCase())) failures.push(`faltou: "${term}"`);
    }
    for (const term of c.mustNotInclude ?? []) {
      if (lower.includes(term.toLowerCase())) failures.push(`não podia conter: "${term}"`);
    }
    if (c.expectedCitation && !citesSection(answer, c.expectedCitation)) {
      failures.push(`faltou citar a seção/página ${c.expectedCitation} em (Fonte: …)`);
    }
  }

  return { caseId: c.id, passed: failures.length === 0, answer, failures };
}

/**
 * Alguma fonte citada contém o número como token: "2" casa com "2. Preparação", "2.1" e "p. 2",
 * mas não com "12", "1.2" nem "20". Usa o mesmo parser dos selos da UI (uma definição de citação só).
 */
function citesSection(answer: string, expected: string): boolean {
  const escaped = expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const token = new RegExp(`(?<![\\d.])${escaped}(?!\\d)`);
  return parseCitations(answer).some((s) => s.type === "citation" && token.test(s.source));
}
