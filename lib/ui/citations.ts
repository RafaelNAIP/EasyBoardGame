export type Segment =
  | { type: "text"; text: string }
  | { type: "citation"; source: string; label: string };

/**
 * `(Fonte: …)` (Portuguese answers) or `(Source: …)` (English and other languages, Phase L),
 * with up to one level of nested parentheses (e.g. "3. Turno (p. 3)").
 */
const CITATION = /\(\s*(?:fonte|source):\s*((?:[^()]|\([^()]*\))*)\)/gi;
const PAGE = /\bpp?\.\s*(\d+(?:\s*[-–]\s*\d+)?)/gi;
const SECTION = /^§?\s*(\d+(?:\.\d+)*)\.?(?=\s|\(|$)/;

/**
 * Splits a text into plain segments and `(Fonte: …)` / `(Source: …)` citations, in order.
 * Several sources separated by ";" become separate citations. An empty "(Fonte: )"
 * or an unclosed one stays as text. Never produces an empty text segment.
 */
export function parseCitations(text: string): Segment[] {
  const out: Segment[] = [];
  let buffer = "";
  let last = 0;

  for (const m of text.matchAll(CITATION)) {
    const sources = (m[1] ?? "")
      .split(";")
      .map((s) => s.trim())
      .filter((s) => s !== "");
    buffer += text.slice(last, m.index);
    last = m.index + m[0].length;

    if (sources.length === 0) {
      buffer += m[0]; // empty "(Fonte: )": stays as text
      continue;
    }
    if (buffer) out.push({ type: "text", text: buffer });
    buffer = "";
    for (const source of sources) out.push({ type: "citation", source, label: citationLabel(source) });
  }

  buffer += text.slice(last);
  if (buffer) out.push({ type: "text", text: buffer });
  return out;
}

/**
 * Short badge label: "3. Turno, 3.1 Comprar, p. 3" → "§3.1 · p. 3".
 * Uses the most specific numbered section (the last one) and the last cited page.
 * With no number at all, returns the source text itself.
 */
export function citationLabel(source: string): string {
  const s = source.trim();

  let page: string | undefined;
  for (const m of s.matchAll(PAGE)) page = m[1]!.replace(/\s+/g, "");

  let section: string | undefined;
  for (const part of s.split(",")) {
    const p = part.trim();
    if (/^pp?\./i.test(p)) continue;
    const m = SECTION.exec(p);
    if (m) section = m[1];
  }

  const parts = [section && `§${section}`, page && `p. ${page}`].filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : s;
}
