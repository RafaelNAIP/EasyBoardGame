import type { UIMessage } from "ai";
import type { Config, GameId, Message } from "../core/types";
import { textOfParts } from "../core/api";
import { ChatRequestSchema } from "../core/schemas";
import { MAX_HISTORY_MESSAGES, MAX_QUESTION_CHARS } from "../core/limits";
import { FREE_MODEL, freeHistory } from "../core/free-input";
import { isModelName, providerOfModel, type LlmProviderId } from "../core/providers";
import { conversationSearchText, lastUserQuestion } from "../core/context";
import { friendlyErrors, type FriendlyErrorSet } from "../llm/friendly-errors";

/** What the parse needs from the server: its key (local mode only) and its default model. */
export interface ChatRequestDeps {
  /** Server key, used only when no key comes in the header. Absent on deploy. */
  serverApiKey?: string;
  llm: Pick<Config["llm"], "provider" | "model">;
  /**
   * The free test's key (Phase G2), offered only when the free test is on AND the request comes from
   * our own site (Origin). Used when no key comes in the header and there is no server key.
   */
  freeApiKey?: string;
}

/** A /api/chat body that passed every check, with everything the answer needs from it. */
export interface ChatRequest {
  gameId: GameId;
  /** The user's key (header) or, in local mode, the server's. */
  apiKey: string;
  model: string;
  provider: LlmProviderId;
  /** Site language, only for our error messages (Phase L). Never reaches the model. */
  locale: unknown;
  /** The last MAX_HISTORY_MESSAGES messages, starting at a user message. */
  history: UIMessage[];
  /** Last user question of the whole body: the route picks the retrieval mode with it (Phase R). */
  question: string;
  /** Anonymous session id (Phase X), or null if missing or odd. */
  sessionId: string | null;
  /** true = served by the free test (Phase G2): fixed model, text-only capped history. Absent otherwise. */
  free?: true;
}

export type ParsedChatRequest = { ok: true; request: ChatRequest } | { ok: false; response: Response };

/** Visible ASCII characters, no spaces, up to 256: rejects line breaks and pasted junk. */
const KEY_FORMAT = /^[\x21-\x7E]{1,256}$/;

type KeyResult =
  | { ok: true; key: string; own: boolean; free?: true }
  | { ok: false; code: "missing_key" | "invalid_key" };

function resolveApiKey(
  header: string | null | undefined,
  serverKey: string | undefined,
  freeKey: string | undefined,
): KeyResult {
  const trimmed = header?.trim();
  if (trimmed) {
    // A malformed key never falls back to the server's: the user needs to know they got it wrong.
    return KEY_FORMAT.test(trimmed)
      ? { ok: true, key: trimmed, own: true }
      : { ok: false, code: "invalid_key" };
  }
  if (serverKey) return { ok: true, key: serverKey, own: false };
  // Last resort before the 401: the free test's key (never reached with a malformed own key above).
  return freeKey ? { ok: true, key: freeKey, own: false, free: true } : { ok: false, code: "missing_key" };
}

type ModelResult =
  | { ok: true; model: string }
  | { ok: false; code: "invalid_model" | "model_needs_own_key"; error: string };

/**
 * With their own key, the user pays: any Claude, Gemini or GPT model (Phase P). With the server
 * key (local mode) or the free test's, only the default, so nobody spends the owner's account on a
 * pricier model.
 */
function resolveModel(
  requested: unknown,
  defaultModel: string,
  ownKey: boolean,
  errors: FriendlyErrorSet,
): ModelResult {
  if (requested === undefined) return { ok: true, model: defaultModel };
  const model = typeof requested === "string" ? requested.trim() : "";
  if (!isModelName(model)) {
    return { ok: false, code: "invalid_model", error: errors.invalidModel };
  }
  if (!ownKey && model !== defaultModel) {
    return { ok: false, code: "model_needs_own_key", error: errors.modelNeedsOwnKey };
  }
  return { ok: true, model };
}

/**
 * The last MAX_HISTORY_MESSAGES messages, starting at a user message
 * (a conversation sent to the model starts with the user).
 */
function recentHistory(messages: UIMessage[]): UIMessage[] {
  const window = messages.slice(-MAX_HISTORY_MESSAGES);
  const firstUser = window.findIndex((m) => m.role === "user");
  return firstUser > 0 ? window.slice(firstUser) : window;
}

/** Text of the last user message, as the retriever and the retrieval-mode flag read it. */
export function questionOf(messages: UIMessage[]): string {
  return lastUserQuestion(messages.map(toDomainMessage));
}

/** What the RAG search gets: the last question plus the one before it (conversationSearchText). */
export function searchTextOf(messages: UIMessage[]): string {
  return conversationSearchText(messages.map(toDomainMessage));
}

function toDomainMessage(m: UIMessage): Message {
  return { role: m.role === "assistant" ? "assistant" : "user", content: textOfParts(m) };
}

/** Reads a field of a body that wasn't validated yet. */
function rawField(body: unknown, name: string): unknown {
  return typeof body === "object" && body !== null && name in body ? (body as Record<string, unknown>)[name] : undefined;
}

/**
 * Parses and checks a /api/chat body ONCE, in this order (each failure is the Response to send):
 *   0. key (header or server)  → 401, before anything else: without a key nothing runs
 *   1. envelope (Zod)          → 400 invalid_request
 *   2. chosen model (F10)      → 400 invalid_model / model_needs_own_key
 *   3. question size           → 400 question_too_long
 */
export function parseChatRequest(
  body: unknown,
  apiKeyHeader: string | null | undefined,
  deps: ChatRequestDeps,
): ParsedChatRequest {
  // Site language (Phase L) and provider of the requested model (Phase P), read before validation
  // so even the first errors come in that language and name that provider. Unknown locale →
  // pt-BR; no model or an unknown name → the server's provider. Neither reaches the model.
  const locale = rawField(body, "locale");
  const requestedModel = rawField(body, "model");
  const provider: LlmProviderId =
    (typeof requestedModel === "string" ? providerOfModel(requestedModel.trim()) : undefined) ?? deps.llm.provider;
  const errors = friendlyErrors(locale, provider);

  const auth = resolveApiKey(apiKeyHeader, deps.serverApiKey, deps.freeApiKey);
  if (!auth.ok) {
    const error = auth.code === "missing_key" ? errors.missingKey : errors.invalidKey;
    return { ok: false, response: Response.json({ code: auth.code, error }, { status: 401 }) };
  }

  const parsed = ChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    // No schema details: the client gets a stable code and a message in its language (A2).
    return {
      ok: false,
      response: Response.json({ code: "invalid_request", error: errors.invalidRequest }, { status: 400 }),
    };
  }

  // The free test has ONE model (Haiku 5.5, Anthropic), whatever LLM_MODEL and LLM_PROVIDER say.
  const chosen = resolveModel(parsed.data.model, auth.free ? FREE_MODEL : deps.llm.model, auth.own, errors);
  if (!chosen.ok) {
    return { ok: false, response: Response.json({ code: chosen.code, error: chosen.error }, { status: 400 }) };
  }

  // Zod validated the envelope; the detailed format of the parts is the AI SDK's job.
  const messages = parsed.data.messages as UIMessage[];
  // Every user message is checked, not just the last one: the history comes from the client and
  // can be forged. Answers have no cap.
  if (messages.some((m) => m.role === "user" && textOfParts(m).length > MAX_QUESTION_CHARS)) {
    return {
      ok: false,
      response: Response.json({ code: "question_too_long", error: errors.questionTooLong }, { status: 400 }),
    };
  }

  const recent = recentHistory(messages);
  return {
    ok: true,
    request: {
      gameId: parsed.data.gameId,
      apiKey: auth.key,
      model: chosen.model,
      provider: auth.free ? "anthropic" : provider,
      locale,
      // The free test pays for these tokens, and the browser sends them: text only, capped.
      history: auth.free ? freeHistory(recent) : recent,
      question: questionOf(messages),
      sessionId: chatSessionId(body),
      ...(auth.free ? { free: true as const } : {}),
    },
  };
}

/** Format of the anonymous session id (a UUID from the browser; anything similar is accepted). */
const SESSION_ID = /^[A-Za-z0-9-]{16,64}$/;

/**
 * Anonymous session id from a /api/chat body (Phase X), or null if missing or odd. The route uses
 * it for the feature flag, so a conversation keeps its variant; null falls back to the IP.
 */
export function chatSessionId(body: unknown): string | null {
  const id = rawField(body, "sessionId");
  return typeof id === "string" && SESSION_ID.test(id) ? id : null;
}
