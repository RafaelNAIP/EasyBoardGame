/** Wrong use of `npm run revisar`: the message already says how to use it. */
export class ReviewUsageError extends Error {
  constructor(problem: string) {
    super(`${problem}\nUso: npm run revisar <id> [--sim]   (--sim pula a confirmação de gasto)`);
    this.name = "ReviewUsageError";
  }
}

const GAME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** `npm run revisar <id> [--sim]`: one game at a time, each with its own report. */
export function parseReviewArgs(argv: string[]): { gameId: string; yes: boolean } {
  let yes = false;
  const ids: string[] = [];
  for (const arg of argv) {
    if (arg === "--sim") yes = true;
    else if (arg.startsWith("-")) throw new ReviewUsageError(`opção desconhecida: ${arg}`);
    else ids.push(arg);
  }
  if (ids.length === 0) throw new ReviewUsageError("falta o id do jogo.");
  if (ids.length > 1) throw new ReviewUsageError("revise um jogo por vez.");
  const gameId = ids[0]!;
  if (!GAME_ID.test(gameId)) {
    throw new ReviewUsageError(`id inválido: "${gameId}" (só letras minúsculas, números e hífen).`);
  }
  return { gameId, yes };
}
