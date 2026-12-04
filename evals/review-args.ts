/** Wrong use of `npm run revisar`: the message already says how to use it. */
export class ReviewUsageError extends Error {
  constructor(problem: string) {
    super(
      `${problem}\nUso: npm run revisar <id> [--sim] [--en]   (--sim pula a confirmação de gasto; --en também pergunta em inglês)`,
    );
    this.name = "ReviewUsageError";
  }
}

const GAME_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * `npm run revisar <id> [--sim] [--en]`: one game at a time, each with its own report.
 * --en (Phase L) adds the standard questions in English.
 */
export function parseReviewArgs(argv: string[]): { gameId: string; yes: boolean; english?: true } {
  let yes = false;
  let english = false;
  const ids: string[] = [];
  for (const arg of argv) {
    if (arg === "--sim") yes = true;
    else if (arg === "--en") english = true;
    else if (arg.startsWith("-")) throw new ReviewUsageError(`opção desconhecida: ${arg}`);
    else ids.push(arg);
  }
  if (ids.length === 0) throw new ReviewUsageError("falta o id do jogo.");
  if (ids.length > 1) throw new ReviewUsageError("revise um jogo por vez.");
  const gameId = ids[0]!;
  if (!GAME_ID.test(gameId)) {
    throw new ReviewUsageError(`id inválido: "${gameId}" (só letras minúsculas, números e hífen).`);
  }
  // `english` only shows up when asked for: the plain call keeps its old shape.
  return { gameId, yes, ...(english && { english: true as const }) };
}
