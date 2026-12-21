/** Did the server say this answer stopped at the output cap (AnswerMetrics.cut)? */
export function answerWasCut(metadata: unknown): boolean {
  return typeof metadata === "object" && metadata !== null && (metadata as { cut?: unknown }).cut === true;
}
