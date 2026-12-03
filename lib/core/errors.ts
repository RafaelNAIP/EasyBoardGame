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

/** Marks stubs not implemented yet. Remove when nothing uses it anymore. */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`TODO: ${what} ainda não implementado`);
    this.name = "NotImplementedError";
  }
}
