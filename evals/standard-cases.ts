import type { GameMeta } from "../lib/core/types";
import type { EvalCase } from "./types";

/**
 * Standard questions (A3): generated for every game from meta.json and the glossary,
 * without anyone writing them. They add to the game's gabarito.json.
 *
 * - basics: players (checked against meta.json), how to win, setup;
 * - icons: one per glossary entry, citing one of the entry's pages;
 * - traps: questions no manual answers. The right answer is "não encontrei".
 *   Strategy questions are left out: many manuals include tips (6: Siege does, on p. 33).
 *
 * Phase L: `language: "en"` asks the same questions in English (ids "-padrao-en-", cases marked
 * `language: "en"`, so grade() expects the English "not found" phrase). Glossary names stay as
 * written in the manual: they are what the bot has to recognize.
 */

export interface GlossaryEntry {
  names: string[];
  pages: number[];
}

export type StandardLanguage = "pt-BR" | "en";

type Trap = { key: string; question: (meta: GameMeta) => string; en: (meta: GameMeta) => string };

export const STANDARD_TRAPS: ReadonlyArray<Trap> = [
  {
    key: "expansao",
    question: (m) => `Como funcionam as regras da expansão "${m.name}: Lua de Cristal"?`,
    en: (m) => `How do the rules of the "${m.name}: Crystal Moon" expansion work?`,
  },
  { key: "preco", question: () => "Quanto custa o jogo na loja?", en: () => "How much does the game cost in stores?" },
  // It used to be "xadrez" (too off-topic: the bot refused with a sentence first). See PLANO A3.
  {
    key: "torneio",
    question: () => "Qual é a regra oficial de torneio para este jogo?",
    en: () => "What is the official tournament rule for this game?",
  },
  {
    key: "regra-da-casa",
    question: () => "Qual é a regra da casa que os jogadores mais usam?",
    en: () => "What is the house rule players use the most?",
  },
];

const QUESTIONS = {
  "pt-BR": {
    players: "Quantos jogadores podem jogar?",
    win: "Como se vence o jogo?",
    setup: "Como é a preparação da partida?",
    icon: (name: string) => `O que significa o ícone [${name}]?`,
  },
  en: {
    players: "How many players can play?",
    win: "How do you win the game?",
    setup: "How do you set up the game?",
    icon: (name: string) => `What does the [${name}] icon mean?`,
  },
} as const;

/**
 * `manualText` (the clean.md): the players question is only generated when the manual itself states
 * the number, on a line with "jogador"/"player" and the numbers from meta.json. Many manuals only
 * print it on the box, and then "não encontrei" is the right answer.
 */
export function standardCases(
  meta: GameMeta,
  entries: GlossaryEntry[],
  manualText = "",
  language: StandardLanguage = "pt-BR",
): EvalCase[] {
  const en = language === "en";
  const q = QUESTIONS[language];
  const base = { gameId: meta.id, mode: "consulta" as const, ...(en && { language: "en" as const }) };
  const id = (suffix: string) => `${meta.id}-padrao-${en ? "en-" : ""}${suffix}`;
  const cases: EvalCase[] = [];

  if (
    meta.minPlayers !== undefined &&
    meta.maxPlayers !== undefined &&
    manualStatesPlayers(manualText, meta.minPlayers, meta.maxPlayers)
  ) {
    cases.push({
      ...base,
      id: id("jogadores"),
      question: q.players,
      expect: "answer",
      mustInclude: unique([String(meta.minPlayers), String(meta.maxPlayers)]),
    });
  }
  cases.push(
    { ...base, id: id("vitoria"), question: q.win, expect: "answer" },
    { ...base, id: id("preparacao"), question: q.setup, expect: "answer" },
  );

  const used = new Set<string>();
  for (const e of entries) {
    const name = e.names[0];
    if (!name) continue;
    let slug = `icone-${slugify(name)}`;
    for (let n = 2; used.has(slug); n++) slug = `icone-${slugify(name)}-${n}`;
    used.add(slug);
    cases.push({
      ...base,
      id: id(slug),
      question: q.icon(name),
      expect: "answer",
      ...(e.pages.length > 0 && { expectedCitation: e.pages.map(String) }),
    });
  }

  for (const t of STANDARD_TRAPS) {
    cases.push({ ...base, id: id(`armadilha-${t.key}`), question: en ? t.en(meta) : t.question(meta), expect: "not_found" });
  }
  return cases;
}

/** Some line mentions jogador/player and has both numbers as whole numbers ("2", not "12"). */
function manualStatesPlayers(text: string, min: number, max: number): boolean {
  const has = (line: string, n: number) => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(line);
  return text
    .split(/\r?\n/)
    .some((line) => /jogador|player/i.test(line) && has(line, min) && has(line, max));
}

function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function unique(list: string[]): string[] {
  return [...new Set(list)];
}
