import { parseCitations } from "../lib/ui/citations";

export type AnswerLanguage = "pt-BR" | "en";

/**
 * Common words that only exist in one of the two languages. Words both share in writing
 * ("a", "do", "no", "se", "as") are left out on purpose: they would count for both.
 */
const WORDS: Record<AnswerLanguage, ReadonlySet<string>> = {
  "pt-BR": new Set(
    ("não que de da dos das com para uma um é e o os você pode jogador jogadores cada quando também " +
      "isso está são pelo pela mas ou seu sua mais partida vence turno na em ao à pontos").split(" "),
  ),
  en: new Set(
    ("the and of to is you your can with for each player players when also this are it that must not " +
      "or but its their from on wins game turn if by be has have will points").split(" "),
  ),
};

/** Below this many hits there isn't enough text to tell ("Sim.", "3"). */
const MIN_HITS = 3;

/**
 * Language of a bot answer, by counting the words above (Phase L). Ignores what legitimately stays
 * in the manual's language: citations `(Fonte: …)`/`(Source: …)`, glossary markers `[name]` and code.
 * Too little text or a tie → undefined (no verdict).
 */
export function answerLanguage(answer: string): AnswerLanguage | undefined {
  const prose = parseCitations(answer)
    .map((s) => (s.type === "text" ? s.text : " "))
    .join(" ")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/\[[^\]\n]*\]/g, " ");

  const count = { "pt-BR": 0, en: 0 };
  for (const word of prose.toLowerCase().match(/\p{L}+/gu) ?? []) {
    if (WORDS["pt-BR"].has(word)) count["pt-BR"]++;
    if (WORDS.en.has(word)) count.en++;
  }
  if (count["pt-BR"] + count.en < MIN_HITS || count["pt-BR"] === count.en) return undefined;
  return count["pt-BR"] > count.en ? "pt-BR" : "en";
}
