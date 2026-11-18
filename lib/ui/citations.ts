export type Segment =
  | { type: "text"; text: string }
  | { type: "citation"; source: string; label: string };

/** `(Fonte: …)` com até um nível de parênteses dentro (ex.: "3. Turno (p. 3)"). */
const CITATION = /\(\s*fonte:\s*((?:[^()]|\([^()]*\))*)\)/gi;
const PAGE = /\bpp?\.\s*(\d+(?:\s*[-–]\s*\d+)?)/gi;
const SECTION = /^§?\s*(\d+(?:\.\d+)*)\.?(?=\s|\(|$)/;

/**
 * Quebra um texto em trechos normais e citações `(Fonte: …)`, na ordem.
 * Várias fontes separadas por ";" viram citações separadas. "(Fonte: )" vazio
 * ou sem fechar fica como texto. Nunca gera trecho de texto vazio.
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
      buffer += m[0]; // "(Fonte: )" vazio: continua sendo texto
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
 * Rótulo curto do selo: "3. Turno, 3.1 Comprar, p. 3" → "§3.1 · p. 3".
 * Usa a seção numerada mais específica (a última) e a última página citada.
 * Sem número nenhum, devolve o próprio texto da fonte.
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
