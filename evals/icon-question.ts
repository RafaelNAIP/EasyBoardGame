import type { EvalCase } from "./types";

/**
 * Icon questions are known by the id: the standard ones ("azul-padrao-icone-moeda", "-padrao-en-icone-")
 * and the gabarito ones, whose id starts with "icone-" ("azul-icone-moeda-no-canto").
 */
export function isIconQuestion(c: EvalCase): boolean {
  return c.expect === "answer" && /^-(?:padrao-(?:en-)?)?icone-/.test(c.id.slice(c.gameId.length));
}
