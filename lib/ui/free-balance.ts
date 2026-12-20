import { FREE_BALANCE_PATH, parseFreeBalance, type FreeBalance, type FreeBlockCode } from "../core/api";

/** What the chat knows about the free test: not asked yet, or the server's answer. */
export type FreeState = "loading" | FreeBalance;

/** Which card text a block gets. */
export type FreeCardKind = "person" | "ip" | "group" | "siteDay" | "siteMonth" | "ipUnknown" | "invite";

const CARD_KINDS: Record<FreeBlockCode, FreeCardKind> = {
  free_person_limit: "person",
  free_ip_limit: "ip",
  free_group_limit: "group",
  free_site_day_limit: "siteDay",
  free_site_month_limit: "siteMonth",
  free_ip_unknown: "ipUnknown",
  free_invite_unavailable: "invite",
};

export function freeCardKind(code: FreeBlockCode): FreeCardKind {
  return CARD_KINDS[code];
}

/** `free.questionsLeft` of an answer's metadata, or undefined when it is missing or odd. */
export function freeQuestionsLeftOf(metadata: unknown): number | undefined {
  if (typeof metadata !== "object" || metadata === null) return undefined;
  const free = (metadata as { free?: unknown }).free;
  if (typeof free !== "object" || free === null) return undefined;
  const left = (free as { questionsLeft?: unknown }).questionsLeft;
  return typeof left === "number" && Number.isInteger(left) && left >= 0 ? left : undefined;
}

/** After an answer: the counter follows the metadata, and 0 left is already the person's limit. */
export function freeAfterAnswer(state: FreeState, questionsLeft: number | undefined): FreeState {
  if (state === "loading" || !state.enabled || questionsLeft === undefined) return state;
  const left = Math.min(questionsLeft, state.limit);
  const { code: _code, resetsAt: _resetsAt, ...rest } = state;
  return left === 0 ? { ...rest, questionsLeft: 0, code: "free_person_limit" } : { ...rest, questionsLeft: left };
}

/** After a 429 of the free test: shows the block at once (the next read of the balance confirms it). */
export function freeAfterBlock(state: FreeState, block: { code: FreeBlockCode; resetsAt?: string }): FreeState {
  if (state === "loading" || !state.enabled) return state;
  return {
    ...state,
    questionsLeft: block.code === "free_person_limit" ? 0 : state.questionsLeft,
    code: block.code,
    ...(block.resetsAt ? { resetsAt: block.resetsAt } : {}),
  };
}

/**
 * The read made right after a 429. The route that refused knew the question's real worst case and the
 * read does not, so near a money cap the read still says "free": it never lifts the block.
 */
export function freeAfterRefusedRead(state: FreeState, read: FreeBalance): FreeState {
  const blocked = state !== "loading" && state.enabled && state.code !== undefined;
  return blocked && !(read.enabled && read.code) ? state : read;
}

/** Back on the tab: is the balance on screen worth reading again? Not while its block has yet to lift. */
export function freeIsStale(state: FreeState, now: Date): boolean {
  if (state === "loading" || !state.enabled) return false;
  return !state.code || !state.resetsAt || Date.parse(state.resetsAt) <= now.getTime();
}

/** Reads GET /api/free. Any failure (network, status, odd body) means "off": the screen stays as it was. */
export async function fetchFreeBalance(signal?: AbortSignal): Promise<FreeBalance> {
  try {
    const res = await fetch(FREE_BALANCE_PATH, { cache: "no-store", signal });
    return res.ok ? parseFreeBalance(await res.json()) : { enabled: false };
  } catch {
    return { enabled: false };
  }
}
