import { MANUAL_FILES, type ManualStore } from "./ports";
import { RAG_MIN_MANUAL_CHARS } from "./limits";
import type { GameId } from "./types";

/**
 * Games that passed the evals in RAG mode: ingested, then 2 approved rounds in a row
 * (docs/decisions/rag-vs-full-context.md). A new large manual gets the whole-manual mode until it is here.
 */
export const RAG_APPROVED_GAMES: readonly GameId[] = ["rainbow-six-siege"];

/**
 * Which games may use RAG: approved in the evals AND with a manual above RAG_MIN_MANUAL_CHARS (below
 * it the whole manual is about as cheap, and faster). A manual that cannot be read answers false: the
 * whole-manual path then reports the problem as it always did.
 */
export function ragGameRule(
  store: ManualStore,
  approved: readonly GameId[] = RAG_APPROVED_GAMES,
): (gameId: GameId) => Promise<boolean> {
  return async (gameId) => {
    if (!approved.includes(gameId)) return false;
    try {
      return (await store.readFile(gameId, MANUAL_FILES.clean)).length > RAG_MIN_MANUAL_CHARS;
    } catch {
      return false;
    }
  };
}
