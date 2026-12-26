import type { EvalCase } from "./types";

type Language = NonNullable<EvalCase["language"]>;

/**
 * Numbers written out ("dois a cinco", "twenty-two"), so the grader accepts them where the gabarito
 * asks for a digit. Covers 2 to 100. "um"/"uma"/"one" alone stay out: they are nearly always an
 * article, and would make every `mustInclude: ["1"]` pass.
 */
const UNITS: Record<Language, Record<string, number>> = {
  "pt-BR": {
    dois: 2, duas: 2, três: 3, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
    onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16,
    dezessete: 17, dezassete: 17, dezoito: 18, dezenove: 19, dezanove: 19, cem: 100,
  },
  en: {
    two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
    thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  },
};

const TENS: Record<Language, Record<string, number>> = {
  "pt-BR": {
    vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
  },
  en: { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
};

/** Only after a ten: "vinte e um" is 21. */
const ONE: Record<Language, Record<string, number>> = { "pt-BR": { um: 1, uma: 1 }, en: { one: 1 } };

function pattern(language: Language): RegExp {
  const any = (words: Record<string, number>) => Object.keys(words).join("|");
  const joiner = language === "en" ? String.raw`[\s-]` : String.raw`\s+e\s+`;
  // Bigger numbers are matched whole and left alone: "cento e cinco" is not 5, "dois mil" is not 2.
  const before = language === "en" ? String.raw`(?:hundred|thousand)\s+(?:and\s+)?` : String.raw`(?:\p{L}*(?:cento|centos|centas)|mil)\s+(?:e\s+)?`;
  const after = language === "en" ? String.raw`\s+(?:hundred|thousand)` : String.raw`\s+mil`;
  const units = any(UNITS[language]);
  return new RegExp(
    String.raw`(?<![\p{L}\d])(${before})?(?:(${any(TENS[language])})(?:${joiner}(${units}|${any(ONE[language])}))?|(${units}))(${after})?(?![\p{L}\d])`,
    "giu",
  );
}

const PATTERNS: Record<Language, RegExp> = { "pt-BR": pattern("pt-BR"), en: pattern("en") };

function toDigits(text: string, language: Language): string {
  const value = (word: string | undefined) => {
    const w = word?.toLowerCase() ?? "";
    return TENS[language][w] ?? UNITS[language][w] ?? ONE[language][w] ?? 0;
  };
  return text.replace(
    PATTERNS[language],
    (whole: string, before?: string, tens?: string, unit?: string, alone?: string, after?: string) =>
      before || after ? whole : String(value(tens) + value(unit) + value(alone)),
  );
}

/** `term` has a digit and the answer says that same whole number in words ("2" ≠ "doze", "vinte e dois"). */
export function includesSpelledNumber(answer: string, term: string, language: Language): boolean {
  if (!/\d/.test(term)) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<!\\d)${escaped}(?!\\d)`, "i").test(toDigits(answer, language));
}
