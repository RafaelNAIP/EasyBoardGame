import { NOT_FOUND_ANSWERS } from "../lib/core/prompt";
import { parseCitations } from "../lib/ui/citations";
import { answerLanguage } from "./answer-language";
import { isIconQuestion } from "./icon-question";
import { sectionsNamedWithoutPage, type ManualSection } from "./sections";
import { includesSpelledNumber } from "./spelled-numbers";
import type { EvalCase, EvalResult } from "./types";

/**
 * Grades an answer against the gabarito (deterministic checks, no LLM).
 * - not_found: the answer must START with the exact phrase of the case's language (making things up
 *   before it is hallucination; the other language's phrase is the wrong language).
 * - answer: must not start with a "not found" phrase in any language (refusal); required/forbidden
 *   terms are case-insensitive, and a required number also counts written out ("dois" for "2"); the expected section/page must appear inside a `(Fonte: …)` or
 *   `(Source: …)` (or, with `sections`, the right section named with no page); and it must come in the case's language (when the text says enough to tell).
 * TODO (v2): LLM grader for "ensino" mode (step order, completeness).
 */
export interface GradeOptions {
  /** Pages that exist in the manual (the validator's stats.pages). With them, a made-up page fails. */
  knownPages?: number[];
  /** The manual's sections. With them, naming the right section without a page counts as citing it. */
  sections?: ManualSection[];
}

/**
 * Phrases that expose the RAG retrieval to the person: what the model "has", "read" or was "given"
 * ("o trecho que tenho", "os trechos disponíveis", "the provided context"). Plain "trecho" is
 * ordinary Portuguese for a passage of the manual and stays allowed.
 */
/** Start of the failure for an answer that talks about the search; approval.ts counts these apart. */
export const RETRIEVAL_LEAK = "falou da busca para a pessoa:";

const RETRIEVAL_WORDS = new RegExp(
  [
    String.raw`\btrechos?(?:\s+do\s+manual)?\s+(?:que\s+(?:eu\s+)?(?:tenho|li|encontrei|recebi)|dispon[ií]ve(?:l|is))`,
    String.raw`\bcontexto\s+(?:fornecido|dispon[ií]vel|que\s+(?:eu\s+)?(?:tenho|recebi))`,
    String.raw`\bexcerpts?\s+(?:(?:that\s+)?i\s+(?:have|was\s+given|received)|provided|available)\b`,
    String.raw`\b(?:provided|given)\s+(?:context|excerpts?)\b`,
    // The same leak without "trecho": what the model "has" or what is available "for this question".
    String.raw`\b(?:textos?|conte[úu]dos?|material|informa(?:ção|ções)|se(?:ção|ções)|partes?)(?:\s+do\s+manual)?\s+(?:que\s+(?:eu\s+)?(?:tenho(?!\s+(?:de|que)\b)|recebi\b)|dispon[ií]ve(?:l|is)\s+(?:aqui|para\s+(?:esta|essa|a\s+sua|sua)\s+pergunta)\b)`,
    String.raw`\b(?:texts?|sections?|information|material|content|parts?)\s+(?:(?:that\s+)?i\s+(?:have|was\s+given|received)|available\s+(?:here|for\s+(?:this|your)\s+question))\b`,
  ].join("|"),
  "i",
);

/** Start of the failure for an answer that exposes the optional vocabulary list (Phase E). */
export const OTHER_NAMES_LEAK = "falou da lista de outros nomes para a pessoa:";

// Match references to the internal list, not ordinary lists or statements of equivalence.
const OTHER_NAMES_WORDS = new RegExp(
  [
    String.raw`\b(?:outros-nomes|other-names)(?:\.json)?\b`,
    String.raw`\b(?:lista|tabela|mapa)\s+de\s+(?:equival[êe]ncias?|equivalentes|sin[ôo]nimos?|outros\s+nomes|nomes\s+alternativos|(?:nomes|termos)\s+equivalentes)\b`,
    String.raw`\b(?:equivalence|synonym|alias|other\s+names|alternat(?:ive|e)\s+names|equivalent\s+(?:names|terms))\s+(?:list|table|map|mapping)\b`,
    String.raw`\b(?:list|table|map|mapping)\s+of\s+(?:equivalences?|equivalents|synonyms?|aliases|other\s+names|alternat(?:ive|e)\s+names|equivalent\s+(?:names|terms))\b`,
    String.raw`\b(?:lista\s+de\s+termos|list\s+of\s+terms)\b`,
    // A reference to this/that list must link terms in the same clause, without a qualified list or numeric conversion.
    String.raw`\b(?:nesta|nessa)\s+lista\b(?!\s+d(?:e|[oa]s?)\b)[^.!?;\r\n]*?(?:\b(?:correspondem?|equivalem?)\b(?!\s+(?:a|ao|aos|as|à|às)\s+\d)|\s+é\s+outro\s+nome\b)`,
    String.raw`\bin\s+(?:this|that)\s+list\b(?!\s+of\b)[^.!?;\r\n]*?\b(?:corresponds?\s+to|equates?\s+to|(?:is|are)\s+equivalent\s+to|is\s+another\s+name)\b(?!\s+\d)`,
  ].join("|"),
  "i",
);

const LANGUAGE_NAMES = { "pt-BR": "português", en: "inglês" } as const;

export function grade(c: EvalCase, answer: string, opts: GradeOptions = {}): EvalResult {
  const failures: string[] = [];
  const lower = answer.toLowerCase();
  // Start of the answer without whitespace and bold/italic ("**Não encontrei…**").
  const head = answer.replace(/^[\s*_]+/, "");
  const notFound = NOT_FOUND_ANSWERS[c.language ?? "pt-BR"];

  if (c.expect === "not_found") {
    if (!head.startsWith(notFound)) {
      failures.push(`esperava "${notFound}" no início da resposta`);
    }
  } else {
    // Only fails a refusal of the question (phrase at the start). The phrase further on points out gaps
    // in the manual (e.g. the "Detalhes" section in ensino mode), which is desired behavior.
    const refusal = Object.values(NOT_FOUND_ANSWERS).find((p) => head.toLowerCase().startsWith(p.toLowerCase()));
    if (refusal) {
      failures.push(`respondeu "${refusal}" para uma regra que existe no manual`);
    }
    const language = c.language ?? "pt-BR";
    const answered = answerLanguage(answer);
    if (answered && answered !== language) {
      failures.push(`respondeu em ${LANGUAGE_NAMES[answered]}, mas a pergunta era em ${LANGUAGE_NAMES[language]}`);
    }
    for (const term of c.mustInclude ?? []) {
      const found = lower.includes(term.toLowerCase()) || includesSpelledNumber(answer, term, language);
      if (!found) failures.push(`faltou: "${term}"`);
    }
    for (const term of c.mustNotInclude ?? []) {
      if (lower.includes(term.toLowerCase())) failures.push(`não podia conter: "${term}"`);
    }
    const expected = c.expectedCitation === undefined ? [] : [c.expectedCitation].flat();
    if (expected.length > 0 && !expected.some((e) => citesSection(answer, e)) && !citesSectionName(c, answer, expected, opts.sections)) {
      failures.push(`faltou citar a seção/página ${expected.join(" ou ")} em (Fonte: …)`);
    }
  }

  // Any answer: the person only knows the manual, never the retrieval behind it (Phase R).
  const retrievalWord = answer.match(RETRIEVAL_WORDS)?.[0];
  if (retrievalWord) failures.push(`${RETRIEVAL_LEAK} "${retrievalWord.toLowerCase()}"`);

  // Markdown around a label must not hide a reference to the list.
  const otherNamesWord = answer.replace(/[*_`]/g, "").match(OTHER_NAMES_WORDS)?.[0];
  if (otherNamesWord) failures.push(`${OTHER_NAMES_LEAK} "${otherNamesWord.toLowerCase()}"`);

  if (!opts.knownPages) return { caseId: c.id, passed: failures.length === 0, answer, failures };

  // Applies to any answer: citing a page that doesn't exist is hallucination, even in a refusal.
  const known = new Set(opts.knownPages);
  const invalidPages = citedPages(answer).filter((p) => !known.has(p));
  if (invalidPages.length > 0) {
    failures.push(`citou página que não existe no manual: ${invalidPages.join(", ")}`);
  }
  return { caseId: c.id, passed: failures.length === 0, answer, failures, invalidPages };
}

/** Pages cited inside (Fonte: …) or (Source: …): "p. 7", "p. 7 e 17", "pp. 2–3", "p. 7, 99". No repeats, in order. */
function citedPages(answer: string): number[] {
  const pages = new Set<number>();
  for (const s of parseCitations(answer)) {
    if (s.type !== "citation") continue;
    for (const m of s.source.matchAll(/\bpp?\.\s*(\d+(?:\s*(?:,|e|a|–|-)\s*\d+)*)/g)) {
      for (const n of m[1]!.matchAll(/\d+/g)) pages.add(Number(n[0]));
    }
  }
  return [...pages].sort((a, b) => a - b);
}

/**
 * Some cited source contains the number as a token: "2" matches "2. Preparação", "2.1" and "p. 2",
 * but not "12", "1.2" or "20". Uses the same parser as the UI badges (a single definition of a citation).
 */
function citesSection(answer: string, expected: string): boolean {
  const escaped = expected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const token = new RegExp(`(?<![\\d.])${escaped}(?!\\d)`);
  return parseCitations(answer).some((s) => s.type === "citation" && token.test(s.source));
}

/**
 * Some source names, with no page, a section whose text is on an expected page. The glossary isn't a
 * printed section, so it only counts for icon questions, which it answers.
 */
function citesSectionName(c: EvalCase, answer: string, expected: string[], sections: ManualSection[] = []): boolean {
  return parseCitations(answer).some(
    (s) =>
      s.type === "citation" &&
      sectionsNamedWithoutPage(s.source, sections).some((n) =>
        n.glossary ? isIconQuestion(c) : n.pages.some((p) => expected.includes(String(p))),
      ),
  );
}
