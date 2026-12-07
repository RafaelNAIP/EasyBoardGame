import { ANALYTICS_EVENTS } from "@/lib/analytics/events";
import { notFoundLanguage } from "@/lib/core/prompt";

/** Answer metrics fields the page forwards (sent by the server; see AnswerMetrics in chat-handler). */
const Metrics = ANALYTICS_EVENTS.answer_received.omit({ game: true }).strip();

type AnswerEvent =
  | ["answer_received", Record<string, unknown>]
  | ["answer_not_found_shown", { game: string; lang: string }];

/**
 * Events of a finished answer (Phase M): answer_received with the server's metrics, plus
 * answer_not_found_shown when it starts with the "not found" phrase. Without valid metrics
 * (interrupted or failed answer), none.
 */
export function answerEvents(game: string, message: { text: string; metadata: unknown }): AnswerEvent[] {
  const metrics = Metrics.safeParse(message.metadata);
  if (!metrics.success) return [];
  const events: AnswerEvent[] = [["answer_received", { game, ...metrics.data }]];
  const lang = notFoundLanguage(message.text);
  if (lang) events.push(["answer_not_found_shown", { game, lang }]);
  return events;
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
