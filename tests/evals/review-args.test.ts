import { describe, expect, it } from "vitest";
import { parseReviewArgs, ReviewUsageError } from "../../evals/review-args";

// npm run revisar <id> [--sim]: one game at a time; --sim skips the cost confirmation.

describe("parseReviewArgs", () => {
  it("só o id → pede confirmação", () => {
    expect(parseReviewArgs(["azul"])).toEqual({ gameId: "azul", yes: false });
  });

  it.each([
    [["azul", "--sim"]],
    [["--sim", "azul"]],
  ])("%j → confirma sozinho", (argv) => {
    expect(parseReviewArgs(argv)).toEqual({ gameId: "azul", yes: true });
  });

  it("sem id → erro que mostra o uso", () => {
    expect(() => parseReviewArgs([])).toThrow(ReviewUsageError);
    expect(() => parseReviewArgs(["--sim"])).toThrow(/npm run revisar <id>/);
  });

  it("dois jogos → erro (um por vez, cada um com o próprio relatório)", () => {
    expect(() => parseReviewArgs(["azul", "catan"])).toThrow(/um jogo por vez/);
  });

  it.each(["--yes", "-y", "--simm"])("opção desconhecida (%s) → erro", (flag) => {
    expect(() => parseReviewArgs(["azul", flag])).toThrow(new RegExp(`opção desconhecida: ${flag}`));
  });

  it.each(["../azul", "Azul", "azul/clean.md", "azul_2", "-azul", "azul-", "a--b"])("id fora do formato (%s) → erro", (id) => {
    expect(() => parseReviewArgs([id])).toThrow(ReviewUsageError);
  });

  it("id com número e hífen é aceito", () => {
    expect(parseReviewArgs(["rainbow-six-siege-2"]).gameId).toBe("rainbow-six-siege-2");
  });
});

// Phase L: --en also asks the standard questions in English.
describe("parseReviewArgs · --en", () => {
  it.each([[["azul", "--en"]], [["--en", "azul", "--sim"]]])("%j → também em inglês", (argv) => {
    expect(parseReviewArgs(argv)).toMatchObject({ gameId: "azul", english: true });
  });

  it("sem --en → só português", () => {
    expect(parseReviewArgs(["azul", "--sim"])).not.toHaveProperty("english");
  });

  it("o uso mostra a opção", () => {
    expect(() => parseReviewArgs([])).toThrow(/\[--en\]/);
  });
});
