import { lintManual } from "../lib/core/manual-lint";
import { GameMetaSchema } from "../lib/core/schemas";
import { GabaritoError, parseGabarito } from "./gabarito-file";
import { manualSections, type ManualSection } from "./sections";
import { standardCases } from "./standard-cases";
import type { EvalCase } from "./types";

export interface GameCases {
  cases: EvalCase[];
  /** Pages that exist in the manual: grade() fails any cited page outside this list. */
  knownPages: number[];
  /** The manual's sections: grade() accepts the right one cited without a page. */
  sections: ManualSection[];
}

/**
 * Test cases for one game: standard questions (meta.json + glossary) and, if present,
 * the game's gabarito.json. Throws if the manual fails the validator or if the gabarito
 * is invalid: better to stop before spending tokens.
 */
export function buildGameCases(input: {
  gameId: string;
  metaJson: string;
  cleanMd: string;
  gabaritoJson?: string;
  otherNamesJson?: string;
  /** Also the standard questions in English (Phase L, `npm run revisar <id> --en`). */
  english?: boolean;
}): GameCases {
  const { gameId, metaJson, cleanMd, gabaritoJson, otherNamesJson, english = false } = input;
  const report = lintManual({ dir: gameId, metaJson, cleanMd, otherNamesJson });
  if (!report.ok) {
    const errors = report.issues
      .filter((i) => i.level === "error")
      .map((i) => `  - ${i.line ? `linha ${i.line}: ` : ""}${i.message}`)
      .join("\n");
    throw new Error(`O manual de "${gameId}" não passa no validador (npm run validar ${gameId}):\n${errors}`);
  }

  const meta = GameMetaSchema.parse(JSON.parse(metaJson)); // the validator already made sure it's valid
  const cases = [
    ...standardCases(meta, report.stats.entries, cleanMd),
    ...(english ? standardCases(meta, report.stats.entries, cleanMd, "en") : []),
    ...(gabaritoJson === undefined ? [] : parseGabarito(gameId, gabaritoJson)),
  ];

  const seen = new Set<string>();
  for (const c of cases) {
    if (seen.has(c.id)) throw new GabaritoError(gameId, `id "${c.id}" repetido (já existe nas perguntas padrão)`);
    seen.add(c.id);
  }
  return { cases, knownPages: report.stats.pages, sections: manualSections(cleanMd) };
}
