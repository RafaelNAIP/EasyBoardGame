import type { GameMeta } from "../lib/core/types";
import type { EvalCase } from "./types";

/**
 * Perguntas padrão (A3): geradas para todo jogo a partir do meta.json e do glossário,
 * sem ninguém escrever. Somam-se ao gabarito.json do jogo.
 *
 * - básicas: jogadores (confere com o meta.json), como se vence, preparação;
 * - ícones: uma por entrada do glossário, citando uma das páginas da entrada;
 * - armadilhas: perguntas que nenhum manual responde. A resposta certa é "não encontrei".
 *   Ficam de fora as de estratégia: muitos manuais trazem dicas (o 6: Siege tem, na p. 33).
 */

export interface GlossaryEntry {
  names: string[];
  pages: number[];
}

export const STANDARD_TRAPS: ReadonlyArray<{ key: string; question: (meta: GameMeta) => string }> = [
  {
    key: "expansao",
    question: (m) => `Como funcionam as regras da expansão "${m.name}: Lua de Cristal"?`,
  },
  { key: "preco", question: () => "Quanto custa o jogo na loja?" },
  // Antes era "xadrez" (fora do assunto demais: o bot recusava com uma frase antes). Ver PLANO A3.
  { key: "torneio", question: () => "Qual é a regra oficial de torneio para este jogo?" },
  { key: "regra-da-casa", question: () => "Qual é a regra da casa que os jogadores mais usam?" },
];

/**
 * `manualText` (o clean.md): a pergunta de jogadores só é gerada quando o próprio manual diz
 * o número, numa linha com "jogador" e os números do meta.json. Muitos manuais só trazem
 * isso na caixa, e aí "não encontrei" é a resposta certa.
 */
export function standardCases(meta: GameMeta, entries: GlossaryEntry[], manualText = ""): EvalCase[] {
  const base = { gameId: meta.id, mode: "consulta" as const };
  const id = (suffix: string) => `${meta.id}-padrao-${suffix}`;
  const cases: EvalCase[] = [];

  if (
    meta.minPlayers !== undefined &&
    meta.maxPlayers !== undefined &&
    manualStatesPlayers(manualText, meta.minPlayers, meta.maxPlayers)
  ) {
    cases.push({
      ...base,
      id: id("jogadores"),
      question: "Quantos jogadores podem jogar?",
      expect: "answer",
      mustInclude: unique([String(meta.minPlayers), String(meta.maxPlayers)]),
    });
  }
  cases.push(
    { ...base, id: id("vitoria"), question: "Como se vence o jogo?", expect: "answer" },
    { ...base, id: id("preparacao"), question: "Como é a preparação da partida?", expect: "answer" },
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
      question: `O que significa o ícone [${name}]?`,
      expect: "answer",
      ...(e.pages.length > 0 && { expectedCitation: e.pages.map(String) }),
    });
  }

  for (const t of STANDARD_TRAPS) {
    cases.push({ ...base, id: id(`armadilha-${t.key}`), question: t.question(meta), expect: "not_found" });
  }
  return cases;
}

/** Alguma linha fala de jogador e traz os dois números como números inteiros ("2", não "12"). */
function manualStatesPlayers(text: string, min: number, max: number): boolean {
  const has = (line: string, n: number) => new RegExp(`(?<!\\d)${n}(?!\\d)`).test(line);
  return text
    .split(/\r?\n/)
    .some((line) => /jogador/i.test(line) && has(line, min) && has(line, max));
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
