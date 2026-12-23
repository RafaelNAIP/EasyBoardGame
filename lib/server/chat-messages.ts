import { convertToModelMessages, type ModelMessage, type UIMessage } from "ai";
import type { ContextChunk, GameMeta, LlmProviderId } from "../core/types";
import { PARTIAL_MANUAL_NOTE, formatManualBlock } from "../core/context";
import type { OtherName } from "../core/other-names";
import { buildSystemPrompt, type AnswerStyle } from "../core/prompt";
import { cacheableSystemMessage } from "../llm/provider";

export interface ModelMessagesInput {
  game: GameMeta;
  chunks: ContextChunk[];
  otherNames?: readonly OtherName[];
  /** Answer style of experiment 001 (Phase X). Default: control. */
  answerStyle?: AnswerStyle;
  provider: LlmProviderId;
  /** true = the chunks are the same for every question of the game (whole manual). */
  stableManual: boolean;
  /** Conversation already cut to the recent window. */
  history: UIMessage[];
}

/**
 * Messages sent to the model. ORDER matters for the cache: the provider caches the prefix
 * tools → system → messages up to the breakpoint. Everything stable comes first; the history
 * (which changes every turn) comes after.
 *   [system] system prompt            (static)
 *   [system] <manual>…</manual>       ← cache breakpoint
 *   [user/assistant…] history         (volatile, after the breakpoint)
 * A game's 1st request: cache write (~1.25× the manual's input); the following ones, within the
 * TTL (~5 min, renewed on every hit): cache read (~0.1×).
 * RAG (Phase R): the chunks change on every question, so the manual block is not a stable prefix.
 * The breakpoint moves to the system prompt, the block stays uncached and a fixed note follows it.
 */
export function buildModelMessages(input: ModelMessagesInput): ModelMessage[] {
  const { game, chunks, otherNames, answerStyle, provider, stableManual, history } = input;
  const systemPrompt = buildSystemPrompt(answerStyle);
  const manualBlock = formatManualBlock(game, chunks, otherNames, !stableManual);
  return [
    stableManual ? { role: "system", content: systemPrompt } : cacheableSystemMessage(systemPrompt, provider),
    stableManual ? cacheableSystemMessage(manualBlock, provider) : { role: "system", content: manualBlock },
    ...(stableManual ? [] : [{ role: "system" as const, content: PARTIAL_MANUAL_NOTE }]),
    ...convertToModelMessages(history),
  ];
}
