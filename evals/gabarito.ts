import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { buildGameCases } from "./game-cases";
import { MANUAL_FILES } from "../lib/core/ports";
import type { ManualSection } from "./sections";
import type { EvalCase } from "./types";

/**
 * Test cases for every game (or only the `ids`): standard questions + `manuais/<id>/gabarito.json`.
 * Each gabarito.json needs at least 1/3 "not_found" cases: those are the ones that catch hallucination.
 * File format: tests/evals/gabarito-file.test.ts and README ("Adicionar um board game").
 */
export function loadCases(
  ids?: string[],
  root = path.resolve(process.env.MANUALS_DIR ?? "manuais"),
  /** Also the standard questions in English (Phase L). */
  english = false,
): { cases: EvalCase[]; knownPages: Record<string, number[]>; sections: Record<string, ManualSection[]> } {
  const games =
    ids && ids.length > 0
      ? ids
      : readdirSync(root).filter((d) => statSync(path.join(root, d)).isDirectory());

  const cases: EvalCase[] = [];
  const knownPages: Record<string, number[]> = {};
  const sections: Record<string, ManualSection[]> = {};
  for (const gameId of games) {
    const dir = path.join(root, gameId);
    for (const file of ["meta.json", "clean.md"]) {
      if (!existsSync(path.join(dir, file))) throw new Error(`falta manuais/${gameId}/${file}`);
    }
    const gabaritoFile = path.join(dir, "gabarito.json");
    const otherNamesFile = path.join(dir, MANUAL_FILES.otherNames);
    const built = buildGameCases({
      gameId,
      metaJson: readFileSync(path.join(dir, "meta.json"), "utf8"),
      cleanMd: readFileSync(path.join(dir, "clean.md"), "utf8"),
      ...(existsSync(gabaritoFile) && { gabaritoJson: readFileSync(gabaritoFile, "utf8") }),
      ...(existsSync(otherNamesFile) && { otherNamesJson: readFileSync(otherNamesFile, "utf8") }),
      english,
    });
    cases.push(...built.cases);
    knownPages[gameId] = built.knownPages;
    sections[gameId] = built.sections;
  }
  return { cases, knownPages, sections };
}
