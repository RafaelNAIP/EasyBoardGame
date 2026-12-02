import type { AnswerMode, GameId } from "../lib/core/types";

/** Uma pergunta-gabarito para avaliar o bot. */
export interface EvalCase {
  id: string;
  gameId: GameId;
  question: string;
  mode: AnswerMode;
  /** "answer" = a regra existe no manual; "not_found" = deve responder a frase exata. */
  expect: "answer" | "not_found";
  /** Trechos/fatos que a resposta DEVE conter (checagem simples por substring, case-insensitive). */
  mustInclude?: string[];
  /** Coisas que NÃO podem aparecer (alucinações conhecidas). */
  mustNotInclude?: string[];
  /** Seção/página que deve ser citada (ex.: "3"); lista = qualquer uma delas serve. */
  expectedCitation?: string | string[];
}

export interface EvalResult {
  caseId: string;
  passed: boolean;
  answer: string;
  failures: string[];
  /** Páginas citadas em (Fonte: …) que não existem no manual. Só quando o grade() conhece as páginas. */
  invalidPages?: number[];
  /** Tokens lidos do cache — valida que o prompt caching está funcionando. */
  cachedInputTokens?: number;
}
