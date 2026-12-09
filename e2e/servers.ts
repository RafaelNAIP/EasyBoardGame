/** Fixed ports of the two E2E servers (neither is 3000, so they never collide with `npm run dev`). */
export const PORT = 3107;
/**
 * Second server on the same build, with no server key (ALLOW_SERVER_KEY=false, like a deploy) and a
 * 1-question-per-hour-per-IP limit (E2E_QUESTION_LIMIT=1): where the error screens come from.
 */
export const STRICT_PORT = 3108;
