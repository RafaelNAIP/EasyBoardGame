import type { EvalCase } from "./types";

const CASE_COUNTS: Record<string, number> = {
  "rainbow-six-siege": 33,
  exemplo: 5,
  coup: 5,
  dixit: 5,
  splendor: 5,
};

export function parseEvalArgs(args: string[]): { gameIds: string[]; e1: boolean } {
  if (!args.includes("--e1")) return { gameIds: args, e1: false };
  if (args.length !== 1) throw new Error("Use --e1 sozinho para medir o conjunto completo.");
  return { gameIds: [], e1: true };
}

/** A missing local gabarito must never look like a successful, cheaper baseline. */
export function selectE1Cases(cases: EvalCase[]): EvalCase[] {
  const selected = cases.filter((c) => c.id.startsWith(`${c.gameId}-e1-`));
  for (const [gameId, expected] of Object.entries(CASE_COUNTS)) {
    const count = selected.filter((c) => c.gameId === gameId).length;
    if (count !== expected) {
      throw new Error(`E1: ${gameId} tem ${count} de ${expected} casos esperados.`);
    }
  }
  for (const c of selected) {
    if (!Object.hasOwn(CASE_COUNTS, c.gameId)) throw new Error(`E1: jogo inesperado (${c.gameId}).`);
  }
  return selected;
}

/** A failed baseline is evidence, so all three rounds must still run and save their reports. */
export async function runE1Rounds(runRound: (round: number) => Promise<boolean>): Promise<boolean> {
  let approved = true;
  for (let round = 1; round <= 3; round++) {
    const passed = await runRound(round);
    approved = approved && passed;
  }
  return approved;
}