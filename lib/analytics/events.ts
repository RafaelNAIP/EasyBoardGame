import { z } from "zod";
import { routing } from "@/i18n/routing";
import { FREE_BLOCK_CODES } from "@/lib/core/api";
import { GameIdSchema } from "@/lib/core/schemas";
import { LLM_PROVIDERS, isModelName } from "@/lib/core/providers";
import { ANSWER_STYLES } from "@/lib/core/prompt";
import { FRIENDLY_ERRORS, type FriendlyErrorKey } from "@/lib/llm/friendly-errors";

/**
 * Product analytics event plan (Phase M): every event the site sends, in one place.
 * Each schema is STRICT and every text field is an id, an enum or a model name: there is no field
 * where a free text (question, answer, provider message) or the BYOK key could fit. An event that
 * doesn't match is dropped, never "cleaned up" and sent.
 */
const Game = GameIdSchema;
const Lang = z.enum(routing.locales);
const Model = z.string().max(64).refine(isModelName);
const Provider = z.enum(LLM_PROVIDERS);
const Count = z.number().int().nonnegative();
/** Variant of experiment 001 (Phase X). Optional: sent only when the server said which one. */
const Variant = z.enum(ANSWER_STYLES).optional();
const ErrorKind = z.enum(Object.keys(FRIENDLY_ERRORS) as [FriendlyErrorKey, ...FriendlyErrorKey[]]);

export const ANALYTICS_EVENTS = {
  question_asked: z.object({ game: Game, lang: Lang, model: Model, isFirstQuestionInSession: z.boolean() }).strict(),
  answer_received: z
    .object({
      game: Game,
      model: Model,
      provider: Provider,
      latencyMs: Count,
      outputTokens: Count.nullable(),
      costUsd: z.number().nonnegative().nullable(),
      cacheHit: z.boolean().nullable(),
      variant: Variant,
    })
    .strict(),
  answer_not_found_shown: z.object({ game: Game, lang: Lang, variant: Variant }).strict(),
  answer_feedback: z.object({ game: Game, model: Model, value: z.enum(["up", "down"]), variant: Variant }).strict(),
  model_switched: z.object({ from: Model, to: Model }).strict(),
  byok_key_added: z.object({ provider: Provider }).strict(),
  /** `freeBlock` (Phase G5): the free test said no; without it, a limit would look like a "generic" error. */
  chat_error: z.object({ kind: ErrorKind, provider: Provider, freeBlock: z.enum(FREE_BLOCK_CODES).optional() }).strict(),
} as const;

export type AnalyticsEventName = keyof typeof ANALYTICS_EVENTS;
export type AnalyticsEventProps<N extends AnalyticsEventName> = z.infer<(typeof ANALYTICS_EVENTS)[N]>;

/** What track() needs from the analytics SDK (PostHog in production, a fake in the tests). */
export interface AnalyticsClient {
  capture(event: string, properties: Record<string, unknown>): void;
}

/**
 * Sends an event if it matches its schema. Returns whether it was sent. Never throws: the
 * analytics being off, offline or broken must never break the chat.
 */
export function track<N extends AnalyticsEventName>(
  client: AnalyticsClient | null,
  name: N,
  props: AnalyticsEventProps<N>,
): boolean {
  if (!client) return false;
  const parsed = ANALYTICS_EVENTS[name].safeParse(props);
  if (!parsed.success) return false;
  try {
    client.capture(name, parsed.data as Record<string, unknown>);
    return true;
  } catch {
    return false;
  }
}
