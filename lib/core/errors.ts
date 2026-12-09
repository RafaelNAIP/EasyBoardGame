/** Domain errors. The route maps each one to an HTTP status. */

export class GameNotFoundError extends Error {
  constructor(public readonly gameId: string) {
    super(`Jogo não encontrado: ${gameId}`);
    this.name = "GameNotFoundError";
  }
}

export class ManualInvalidError extends Error {
  constructor(
    public readonly gameId: string,
    detail: string,
  ) {
    super(`Manual inválido para ${gameId}: ${detail}`);
    this.name = "ManualInvalidError";
  }
}

/** A user tried to save more favorites than MAX_FAVORITES. Phase C. */
export class FavoritesLimitError extends Error {
  constructor(public readonly limit: number) {
    super(`Limite de favoritos atingido: ${limit}`);
    this.name = "FavoritesLimitError";
  }
}
