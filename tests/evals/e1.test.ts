import { describe, expect, it } from "vitest";
import { parseEvalArgs, runE1Rounds, selectE1Cases } from "../../evals/e1";
import type { EvalCase } from "../../evals/types";

function sample(gameId: string, id: string): EvalCase {
  return { gameId, id: `${gameId}-${id}`, question: "Pergunta?", mode: "consulta", expect: "answer" };
}

function fullE1(): EvalCase[] {
  return [
    ...Array.from({ length: 33 }, (_, i) => sample("rainbow-six-siege", `e1-${i}`)),
    ...["exemplo", "coup", "dixit", "splendor"].flatMap((gameId) =>
      Array.from({ length: 5 }, (_, i) => sample(gameId, `e1-${i}`)),
    ),
  ];
}

describe("argumentos do eval E1", () => {
  it("mantém a seleção de jogos do eval normal", () => {
    expect(parseEvalArgs([])).toEqual({ gameIds: [], e1: false });
    expect(parseEvalArgs(["exemplo", "coup"])).toEqual({ gameIds: ["exemplo", "coup"], e1: false });
  });

  it("seleciona o E1 completo somente com --e1", () => {
    expect(parseEvalArgs(["--e1"])).toEqual({ gameIds: [], e1: true });
    expect(() => parseEvalArgs(["--e1", "exemplo"])).toThrow(/--e1.*sozinho/);
    expect(() => parseEvalArgs(["--e1", "--e1"])).toThrow(/--e1.*sozinho/);
  });
});

describe("seleção do E1", () => {
  it("mantém os 53 casos novos em ordem, excluindo os antigos e os padrão", () => {
    const newer = fullE1();
    const cases = [sample("exemplo", "ensino-do-zero"), ...newer, sample("coup", "std-e1-outro")];
    expect(selectE1Cases(cases)).toEqual(newer);
  });

  it("reprova um conjunto incompleto antes de perguntar ao modelo", () => {
    expect(() => selectE1Cases(fullE1().slice(1))).toThrow(/rainbow-six-siege.*32.*33/);
    expect(() => selectE1Cases(fullE1().filter((c) => c.gameId !== "coup"))).toThrow(/coup.*0.*5/);
    expect(() => selectE1Cases([])).toThrow(/rainbow-six-siege.*0.*33/);
  });

  it("reprova casos E1 de um jogo extra", () => {
    expect(() => selectE1Cases([...fullE1(), sample("extra", "e1-vocab")])).toThrow(/extra/);
  });
});

describe("três rodadas de E1", () => {
  it("executa exatamente três rodadas em sequência e mantém a reprovação de cada uma", async () => {
    const order: string[] = [];
    const result = await runE1Rounds(async (round) => {
      order.push(`início ${round}`);
      await Promise.resolve();
      order.push(`fim ${round}`);
      return round !== 1;
    });
    expect(order).toEqual(["início 1", "fim 1", "início 2", "fim 2", "início 3", "fim 3"]);
    expect(result).toEqual(false);
  });

  it("aprova quando as três rodadas são aprovadas", async () => {
    expect(await runE1Rounds(async () => true)).toEqual(true);
  });
});