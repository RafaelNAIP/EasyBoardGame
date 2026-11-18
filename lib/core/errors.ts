/** Erros de domínio. A rota traduz cada um em um status HTTP. */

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

/** Marca stubs ainda não implementados. Remover quando não houver mais usos. */
export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`TODO: ${what} ainda não implementado`);
    this.name = "NotImplementedError";
  }
}
