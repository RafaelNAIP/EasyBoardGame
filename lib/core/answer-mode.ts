/**
 * Requests for a lesson from scratch ("me ensina a jogar", "teach me to play"). They need almost the
 * whole manual, so in RAG mode they go to the full manual instead of a few excerpts (Phase R).
 * Only clear phrasings count: a narrow question about one rule must stay in RAG.
 */
const TEACHING_PATTERNS: RegExp[] = [
  /\bensin(a|e|ar)\b.*\bjogar\b/i,
  /\bcomo (se )?joga(r)?\b/i,
  /\bexpli(ca|que|car)\b.*\bdo (zero|come[cç]o|in[ií]cio)\b/i,
  /\bteach me\b/i,
  /\bhow (do (you|i|we) )?(to )?play\b/i,
  /\bexplain\b.*\bfrom (the )?(start|scratch|beginning)\b/i,
];

export function isTeachingRequest(question: string): boolean {
  return TEACHING_PATTERNS.some((p) => p.test(question));
}
