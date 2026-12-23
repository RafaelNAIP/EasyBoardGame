/**
 * Per-request limits (F10), shared by the chat field (browser) and the route (server).
 * Dependency-free so both sides import the same numbers.
 */

/** Max characters per user message (UTF-16 units, the same count as a field's maxLength). */
export const MAX_QUESTION_CHARS = 2000;

/** Max history messages sent to the model; older ones are dropped. */
export const MAX_HISTORY_MESSAGES = 20;

/** Questions per IP per hour when the server pays for embeddings (RAG, Phase R). */
export const EMBEDDING_QUESTIONS_PER_HOUR = 60;

/** RAG: past this the search (or its counter) counts as failed and the whole manual answers instead. */
export const RAG_SEARCH_TIMEOUT_MS = 5000;

/**
 * RAG only for manuals above this many characters of clean.md (about 20,000 tokens, or 15 full pages).
 * RAG sends about 5,800 tokens of the manual per question, so a small manual gains nothing from it.
 */
export const RAG_MIN_MANUAL_CHARS = 45_000;

/** Chunks the RAG search returns per question (Phase R); config.ts and the container both read it. */
export const DEFAULT_TOP_K = 8;

/** Free test (Phase G, docs/PLANO-TESTE-GRATIS.md): answer size. A 6: Siege lesson once used 4,947 tokens. */
export const FREE_MAX_OUTPUT_TOKENS = 6000;

/** Free test: characters of conversation history sent to the model (the browser sends it, so it is capped). */
export const FREE_MAX_HISTORY_CHARS = 12_000;

/** Free test: fixed extra input tokens in the worst case (message framing the character count misses). */
export const FREE_INPUT_SLACK_TOKENS = 200;

/** Free test: past this the reservation counts as failed and the request is refused (fail closed). */
export const FREE_RESERVE_TIMEOUT_MS = 5000;

/** Free test: how long the person's cookie lives, in seconds (35 days; counters are kept as long). */
export const FREE_COOKIE_MAX_AGE_SECONDS = 35 * 24 * 60 * 60;
