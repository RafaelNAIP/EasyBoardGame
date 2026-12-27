/**
 * Sections of a clean.md and the pages their own text is on. They let grade() accept a source that
 * names the right section but no page ("(Fonte: Bônus)"), which the system prompt allows.
 */
export interface ManualSection {
  /** Heading text, without the "(p. N)". */
  name: string;
  /** Pages of the section's own text, up to the next heading of any level. Empty for the glossary. */
  pages: number[];
  /** The symbol glossary: it isn't printed in the manual, so it only answers icon questions. */
  glossary: boolean;
}

/** Every heading below the game title (level 1), in order. */
export function manualSections(cleanMd: string): ManualSection[] {
  const sections: ManualSection[] = [];
  let current: ManualSection | null = null;
  let page: number | null = null;
  const addPage = () => {
    if (current && !current.glossary && page !== null && !current.pages.includes(page)) current.pages.push(page);
  };

  for (const raw of cleanMd.split(/\r?\n/)) {
    const line = raw.trim();
    const marker = line.match(/^<!--\s*p\.\s*(\d+)\s*-->$/);
    if (marker) {
      // Only counts for the section once some text of it appears on the new page.
      page = Number(marker[1]);
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+?)\s*$/);
    if (heading) {
      const printed = heading[2]!.match(/\s*\(p\.\s*(\d+)\)$/);
      if (printed) page = Number(printed[1]);
      const name = heading[2]!.slice(0, printed?.index).trim();
      current = heading[1]!.length === 1 ? null : { name, pages: [], glossary: /^gloss[áa]r/i.test(name) };
      if (current) sections.push(current);
      addPage();
    } else if (line !== "") {
      addPage();
    }
  }
  return sections;
}

/**
 * Sections named by a citation source that has NO page; empty if it has one or if nothing matches.
 * In a path ("Jogo → Comprar") the last section named is the most specific one.
 */
export function sectionsNamedWithoutPage(source: string, sections: ManualSection[]): ManualSection[] {
  if (/\b(?:pp?\.|p[áa]g(?:ina)?s?\.?|pages?)\s*\d/i.test(source)) return [];
  const text = normalize(source);
  let lastEnd = 0;
  let named: ManualSection[] = [];
  for (const section of sections) {
    const end = endOfName(text, normalize(section.name));
    if (end === 0 || end < lastEnd) continue;
    // Two sections with the same name end at the same place: both stay.
    named = end === lastEnd ? [...named, section] : [section];
    lastEnd = end;
  }
  return named;
}

const NUMBER_PREFIX = String.raw`(?:\d+(?:\.\d+)*\s*[•·.)–-]?\s*)?`;
const SEPARATOR = String.raw`[,:;()→>/—–-]`;

/** Where `name` ends in `text` as a whole item of the path; 0 = not there ("Jogo" is not in "Fim do Jogo"). */
function endOfName(text: string, name: string): number {
  const bare = name.replace(new RegExp(`^${NUMBER_PREFIX}`), "");
  if (bare === "") return 0;
  const escaped = bare.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?:^|${SEPARATOR})\\s*${NUMBER_PREFIX}${escaped}(?=\\s*(?:$|${SEPARATOR}))`, "g");
  let end = 0;
  for (const m of text.matchAll(pattern)) end = m.index + m[0].length;
  return end;
}

function normalize(text: string): string {
  return text.replace(/[*_`"“”]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}
