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

/** Chunks the RAG search returns per question (Phase R); config.ts and the container both read it. */
export const DEFAULT_TOP_K = 8;
