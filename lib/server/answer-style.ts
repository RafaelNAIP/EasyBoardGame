import type { AnswerStyle } from "../core/prompt";
import { anonymousVisitorId, type FlagMap } from "./flags";

export { posthogFlags } from "./flags";
export { retrievalModeOf } from "./retrieval-mode";

/** The PostHog flag of experiment 001 (docs/experiments/001-resposta-curta-primeiro.md). */
export const ANSWER_STYLE_FLAG = "answer_style";

/** answer_style from a visitor's flags: short_first only when the flag is on with that variant. */
export function answerStyleOf(flags: FlagMap): AnswerStyle {
  const flag = flags[ANSWER_STYLE_FLAG];
  return flag?.enabled === true && flag.variant === "short_first" ? "short_first" : "control";
}

export interface AnswerStyleOptions {
  /** ANSWER_STYLE: fixes the style (evals, local) and skips the flag. */
  forced?: AnswerStyle;
  /** The flag reader; absent without a PostHog key (then control). */
  flag?: (distinctId: string) => Promise<AnswerStyle>;
  /** HMAC secret for the anonymous id sent to PostHog. */
  secret: string;
}

/** Picks this conversation's answer style. Same anonymous visitor id as retrieval_mode. */
export async function chooseAnswerStyle(
  opts: AnswerStyleOptions,
  ip: string | null,
  sessionId: string | null,
): Promise<AnswerStyle> {
  if (opts.forced) return opts.forced;
  return opts.flag ? opts.flag(anonymousVisitorId(ip, sessionId, opts.secret)) : "control";
}
