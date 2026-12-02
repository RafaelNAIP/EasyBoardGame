import { lintManual } from "../lib/core/manual-lint";
import { GameMetaSchema } from "../lib/core/schemas";
import { GabaritoError, parseGabarito } from "./gabarito-file";
import { standardCases } from "./standard-cases";
import type { EvalCase } from "./types";

export interface GameCases {
  cases: EvalCase[];
  /** Páginas que existem no manual: o grade() reprova página citada fora desta lista. */
  knownPages: number[];
}

/**
 * Casos de teste de um jogo: perguntas padrão (meta.json + glossário) e, se existir,
 * o gabarito.json do jogo. Lança se o manual não passa no validador ou se o gabarito
 * estiver inválido: melhor parar antes de gastar tokens.
 */
export function buildGameCases(input: {
  gameId: string;
  metaJson: string;
  cleanMd: string;
  gabaritoJson?: string;
}): GameCases {
  const { gameId, metaJson, cleanMd, gabaritoJson } = input;
  const report = lintManual({ dir: gameId, metaJson, cleanMd });
  if (!report.ok) {
    const errors = report.issues
      .filter((i) => i.level === "error")
      .map((i) => `  - ${i.line ? `linha ${i.line}: ` : ""}${i.message}`)
      .join("\n");
    throw new Error(`O manual de "${gameId}" não passa no validador (npm run validar ${gameId}):\n${errors}`);
  }

  const meta = GameMetaSchema.parse(JSON.parse(metaJson)); // o validador já garantiu que é válido
  const cases = [
    ...standardCases(meta, report.stats.entries, cleanMd),
    ...(gabaritoJson === undefined ? [] : parseGabarito(gameId, gabaritoJson)),
  ];

  const seen = new Set<string>();
  for (const c of cases) {
    if (seen.has(c.id)) throw new GabaritoError(gameId, `id "${c.id}" repetido (já existe nas perguntas padrão)`);
    seen.add(c.id);
  }
  return { cases, knownPages: report.stats.pages };
}
