import { isModelName, type LlmProviderId } from "@/lib/core/providers";
import { DEFAULT_MODEL } from "./models";

/**
 * The user's keys (one per provider) and chosen model, kept only in this browser (localStorage).
 * Storage may be missing or throw (private mode, blocked site data): every access
 * fails softly, and the chat keeps working without a saved key.
 */

/** The parts of localStorage we use; injectable for tests. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** One entry per provider (Phase P). The Anthropic one is the entry used before Phase P. */
const KEY_ENTRIES: Record<LlmProviderId, string> = {
  anthropic: "ebg.anthropicKey",
  google: "ebg.googleKey",
  openai: "ebg.openaiKey",
};
const MODEL_ENTRY = "ebg.model";

/** localStorage when the browser allows it; null on the server or when access throws. */
function browserStore(): KeyValueStore | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

function read(store: KeyValueStore | null, entry: string): string | null {
  try {
    return store?.getItem(entry)?.trim() || null;
  } catch {
    return null;
  }
}

function write(store: KeyValueStore | null, entry: string, value: string): boolean {
  if (!store) return false;
  try {
    store.setItem(entry, value);
    return true;
  } catch {
    return false;
  }
}

export function loadProviderKey(
  provider: LlmProviderId,
  store: KeyValueStore | null = browserStore(),
): string | null {
  return read(store, KEY_ENTRIES[provider]);
}

/** Saves the key without surrounding whitespace. An empty key is not saved. */
export function saveProviderKey(
  provider: LlmProviderId,
  key: string,
  store: KeyValueStore | null = browserStore(),
): boolean {
  const trimmed = key.trim();
  return trimmed !== "" && write(store, KEY_ENTRIES[provider], trimmed);
}

export function forgetProviderKey(
  provider: LlmProviderId,
  store: KeyValueStore | null = browserStore(),
): void {
  try {
    store?.removeItem(KEY_ENTRIES[provider]);
  } catch {
    // Nothing else to do: the key could not have been read either.
  }
}

/** The Anthropic key (F10 API, kept for callers from before Phase P). */
export function loadApiKey(store: KeyValueStore | null = browserStore()): string | null {
  return loadProviderKey("anthropic", store);
}

export function saveApiKey(key: string, store: KeyValueStore | null = browserStore()): boolean {
  return saveProviderKey("anthropic", key, store);
}

export function forgetApiKey(store: KeyValueStore | null = browserStore()): void {
  forgetProviderKey("anthropic", store);
}

/** The saved model, or DEFAULT_MODEL when there is none or it isn't a supported model name. */
export function loadModel(store: KeyValueStore | null = browserStore()): string {
  const saved = read(store, MODEL_ENTRY);
  return saved && isModelName(saved) ? saved : DEFAULT_MODEL;
}

export function saveModel(model: string, store: KeyValueStore | null = browserStore()): boolean {
  const trimmed = model.trim();
  return isModelName(trimmed) && write(store, MODEL_ENTRY, trimmed);
}

/**
 * "sk-ant-api03-…wxyz" → "sk-ant-…wxyz". Real keys have ~100 characters; below 20 the
 * prefix + last 4 would reveal most of the key, so only dots.
 */
export function maskKey(key: string): string {
  return key.length >= 20 ?`${key.slice(0, 7)}…${key.slice(-4)}` : "••••";
}
