/**
 * Body of every POST /api/chat from the chat screen. The API key never goes here (it goes in a
 * header); the model only goes with the user's own key (F10). Phase X: `sessionId` is an anonymous
 * id for this conversation, so a feature flag keeps the same variant for the whole chat.
 */
export function chatRequestBody(o: {
  gameId: string;
  locale: string;
  apiKey: string;
  model: string;
  sessionId: string;
}): Record<string, unknown> {
  return o.apiKey
    ? { gameId: o.gameId, locale: o.locale, model: o.model, sessionId: o.sessionId }
    : { gameId: o.gameId, locale: o.locale, sessionId: o.sessionId };
}

/**
 * Random id for one conversation. Lives only in memory (no cookie, no storage): a new page or game
 * starts a new session, the same way the conversation itself is lost on refresh.
 */
export function newSessionId(): string {
  return crypto.randomUUID();
}
