import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { ANSWER_STYLES, notFoundLanguage, type AnswerStyle } from "@/lib/core/prompt";

/** Answer metrics fields the page forwards (sent by the server; see AnswerMetrics in chat-handler). */
const Metrics = ANALYTICS_EVENTS.answer_received.omit({ game: true }).strip();

type AnswerEvent =
  | ["answer_received", Record<string, unknown>]
  | ["answer_not_found_shown", { game: string; lang: string; variant?: AnswerStyle }];

/** The variant of experiment 001 the server used (metadata.answerStyle), only if it is a known one. */
function variantOf(metadata: unknown): { variant?: AnswerStyle } {
  const style = (metadata as { answerStyle?: unknown } | null | undefined)?.answerStyle;
  return ANSWER_STYLES.includes(style as AnswerStyle) ? { variant: style as AnswerStyle } : {};
}

/**
 * Events of a finished answer (Phase M): answer_received with the server's metrics, plus
 * answer_not_found_shown when it starts with the "not found" phrase. Without valid metrics
 * (interrupted or failed answer), none.
 */
export function answerEvents(game: string, message: { text: string; metadata: unknown }): AnswerEvent[] {
  const metrics = Metrics.safeParse(message.metadata);
  if (!metrics.success) return [];
  const variant = variantOf(message.metadata);
  const events: AnswerEvent[] = [["answer_received", { game, ...metrics.data, ...variant }]];
  const lang = notFoundLanguage(message.text);
  if (lang) events.push(["answer_not_found_shown", { game, lang, ...variant }]);
  return events;
}

/**
 * Properties of answer_feedback (👍/👎): the model that wrote the rated answer (from its metadata,
 * else the one picked on screen) and, in Phase X, the variant it was written with.
 */
export function feedbackProps(
  game: string,
  metadata: unknown,
  fallbackModel: string,
  value: "up" | "down",
): { game: string; model: string; value: "up" | "down"; variant?: AnswerStyle } {
  const model = (metadata as { model?: unknown } | null | undefined)?.model;
  return { game, model: typeof model === "string" ? model : fallbackModel, value, ...variantOf(metadata) };
}

/** Questions asked in this visit (page load), across games. */
let questionCount = 0;

/** Counts a question and says whether it is the visit's first. */
export function nextQuestionIsFirst(): boolean {
  questionCount += 1;
  return questionCount === 1;
}

/** Only for the tests. */
export function resetQuestionCount(): void {
  questionCount = 0;
}
