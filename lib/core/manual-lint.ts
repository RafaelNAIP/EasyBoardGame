import { GameMetaSchema } from "./schemas";
import { MANUAL_LICENSES } from "./types";
import { formatOtherNamesBlock, OtherNamesError, parseOtherNames } from "./other-names";

/**
 * Validator for a game's manual (`meta.json` + `clean.md`), no tokens and no I/O.
 * Checks the format described in the README ("Adicionar um board game"): symbol glossary
 * at the top, every icon as a `[name]` defined in the glossary, pages in order.
 * Errors block the game; warnings only flag things.
 */

export type LintCode =
  | "meta_invalid_json"
  | "meta_invalid"
  | "meta_id_mismatch"
  | "meta_players"
  | "meta_publisher_missing"
  | "meta_license_missing"
  | "meta_license_local"
  | "other_names_invalid"
  | "glossary_missing"
  | "glossary_not_first"
  | "glossary_entry_malformed"
  | "glossary_duplicate"
  | "glossary_unused"
  | "glossary_page_unknown"
  | "glossary_entry_no_page"
  | "marker_undefined"
  | "marker_symbol"
  | "marker_generic"
  | "marker_note"
  | "illegible"
  | "page_order"
  | "page_skipped"
  | "pages_missing";

export interface LintIssue {
  level: "error" | "warning";
  code: LintCode;
  message: string;
  /** Line in clean.md (1-based), when the problem has a location. */
  line?: number;
}

export interface LintReport {
  issues: LintIssue[];
  /** true = no errors (warnings don't count). */
  ok: boolean;
  stats: {
    glossaryEntries: number;
    /** Glossary entries in order (names and pages), used to generate the standard questions. */
    entries: Array<{ names: string[]; pages: number[] }>;
    /** Printed pages found, in text order, without repeats. */
    pages: number[];
    /** Estimated manual and optional names size in tokens (~2.3 characters per token, measured on 6: Siege). */
    tokensEstimate: number;
  };
}

export interface LintInput {
  /** Folder name in manuais/. */
  dir: string;
  metaJson: string;
  cleanMd: string;
  otherNamesJson?: string;
  /** Publishing mode (PR to the repository): publisher and license required, "local" rejected. */
  publishing?: boolean;
}

/** "Glossário de símbolos" or, for manuals prepared in English (Phase L), "Symbol glossary". */
const GLOSSARY_HEADING = /^##\s+(?:Glossário de símbolos|Symbol glossary)\s*$/i;
const PAGE_MARKER = /^<!--\s*p\.\s*(\d+)\s*-->$/;
const HEADING_PAGE = /^#{1,6}\s.*\(p\.\s*(\d+)\)\s*$/;
const MARKER = /\[([^[\]\n]+)\](?!\()/g;
const BOLD_NAME = /\*\*\[([^\]]+)\]\*\*/g;
/** Marker name: letters, digits, spaces and simple punctuation. Must contain a letter. */
const NAME_CHARS = /^[\p{L}\p{N}\s+\-/.,:'’()ºª°!?]+$/u;
/** "[Imagem: …]", "[Observação: …]": a transcriber's note, not an icon. */
const NOTE = /^\p{L}[\p{L} ]{1,30}:\s+\S/u;
const GENERIC_NAMES = new Set(["icone", "simbolo"]);

interface Line {
  n: number;
  text: string;
  /** Front matter or code block: not manual text. */
  skip: boolean;
}

interface Entry {
  line: number;
  names: string[];
  pages: number[];
}

export function lintManual({ dir, metaJson, cleanMd, otherNamesJson, publishing = false }: LintInput): LintReport {
  const issues: LintIssue[] = [];
  const error = (code: LintCode, message: string, line?: number) =>
    issues.push({ level: "error", code, message, ...(line && { line }) });
  const warning = (code: LintCode, message: string, line?: number) =>
    issues.push({ level: "warning", code, message, ...(line && { line }) });

  lintMeta(dir, metaJson, publishing, error);
  let otherNamesChars = 0;
  if (otherNamesJson !== undefined) {
    try {
      const entries = parseOtherNames(otherNamesJson, cleanMd);
      otherNamesChars = 1 + formatOtherNamesBlock(entries).length;
    } catch (err) {
      if (!(err instanceof OtherNamesError)) throw err;
      error("other_names_invalid", err.message);
    }
  }

  const lines = toLines(cleanMd);
  const pages = collectPages(lines, error, warning);

  // ---------- glossary ----------
  const start = lines.findIndex((l) => !l.skip && GLOSSARY_HEADING.test(l.text));
  const hasGlossary = start >= 0;
  let end = start;
  const entries: Entry[] = [];
  const entryLines = new Map<number, string>(); // line → the part of the line that is text (description)

  if (!hasGlossary) {
    error("glossary_missing", 'Falta a seção "## Glossário de símbolos" no topo do clean.md.');
  } else {
    const before = lines.slice(0, start).find(
      (l) => !l.skip && (/^##\s/.test(l.text) || PAGE_MARKER.test(l.text.trim())),
    );
    if (before) {
      error(
        "glossary_not_first",
        "O glossário precisa vir antes da primeira seção e da primeira página.",
        lines[start]!.n,
      );
    }

    end = start + 1;
    while (
      end < lines.length &&
      !(
        !lines[end]!.skip &&
        (/^#{1,2}\s/.test(lines[end]!.text) || PAGE_MARKER.test(lines[end]!.text.trim()))
      )
    ) {
      const l = lines[end]!;
      if (!l.skip && /^[-*]\s/.test(l.text)) {
        const parsed = parseEntry(l.text);
        if (!parsed) {
          error(
            "glossary_entry_malformed",
            "Entrada do glossário fora do formato `- **[nome]**: descrição. Significado. (p. N)`.",
            l.n,
          );
          entryLines.set(l.n, l.text);
        } else {
          entries.push({ line: l.n, names: parsed.names, pages: parsed.pages });
          entryLines.set(l.n, parsed.description);
        }
      }
      end++;
    }
  }

  const defined = new Map<string, number>();
  for (const e of entries) {
    for (const name of e.names) {
      if (!isValidName(name)) {
        error("marker_symbol", `[${name}] no glossário: use um nome em palavras, não símbolo.`, e.line);
      }
      if (defined.has(name)) {
        error("glossary_duplicate", `[${name}] está definido duas vezes no glossário.`, e.line);
      } else {
        defined.set(name, e.line);
      }
    }
  }

  // ---------- marcadores no texto ----------
  const used = new Set<string>();
  lines.forEach((l, i) => {
    if (l.skip) return;
    const inGlossary = hasGlossary && i > start && i < end;
    const text = inGlossary ? entryLines.get(l.n) : l.text;
    if (text === undefined) return; // glossary paragraph that isn't an entry: just explanation

    for (const m of stripInlineCode(text).matchAll(MARKER)) {
      const raw = m[1]!;
      const name = raw.trim();
      if (name === "") continue; // checkbox "- [ ]"
      if (/^(?:ileg[ií]vel|illegible)/i.test(name)) {
        error("illegible", `Trecho marcado como ilegível: [${raw}]. Transcreva ou remova.`, l.n);
      } else if (NOTE.test(name)) {
        error(
          "marker_note",
          `Nota entre colchetes parece ícone: tire os colchetes e escreva como "> Figura: …" ou "> Nota: …".`,
          l.n,
        );
      } else if (!isValidName(name)) {
        error("marker_symbol", `[${raw}]: use o nome do ícone em palavras, não o símbolo.`, l.n);
      } else if (GENERIC_NAMES.has(normalize(name))) {
        error("marker_generic", `[${raw}] não diz qual ícone é: use o nome dele no glossário.`, l.n);
      } else if (hasGlossary && !defined.has(name)) {
        error("marker_undefined", `[${name}] não está no glossário (confira a grafia).`, l.n);
      } else if (!inGlossary) {
        used.add(name);
      }
    }
  });

  // ---------- glossary checks ----------
  const pageSet = new Set(pages);
  for (const e of entries) {
    for (const name of e.names) {
      if (isValidName(name) && !used.has(name)) {
        warning("glossary_unused", `[${name}] está no glossário mas não aparece no texto.`, e.line);
      }
    }
    if (pageSet.size === 0) continue;
    if (e.pages.length === 0) {
      warning("glossary_entry_no_page", `[${e.names.join("], [")}] sem página "(p. N)".`, e.line);
    }
    const unknown = e.pages.filter((p) => !pageSet.has(p));
    if (unknown.length > 0) {
      error(
        "glossary_page_unknown",
        `[${e.names.join("], [")}] cita página que não existe no manual: ${unknown.join(", ")}.`,
        e.line,
      );
    }
  }

  return {
    issues,
    ok: !issues.some((i) => i.level === "error"),
    stats: {
      glossaryEntries: defined.size,
      entries: entries.map((e) => ({ names: e.names, pages: e.pages })),
      pages,
      tokensEstimate: Math.ceil(((cleanMd.length + otherNamesChars) * 10) / 23),
    },
  };
}

// ---------- partes ----------

function lintMeta(
  dir: string,
  metaJson: string,
  publishing: boolean,
  error: (code: LintCode, message: string) => void,
): void {
  let json: unknown;
  try {
    json = JSON.parse(metaJson);
  } catch {
    error("meta_invalid_json", "meta.json não é um JSON válido.");
    return;
  }
  const parsed = GameMetaSchema.safeParse(json);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".") || "(raiz)").join(", ");
    error("meta_invalid", `meta.json inválido nos campos: ${fields}.`);
    return;
  }
  const meta = parsed.data;
  if (meta.id !== dir) {
    error("meta_id_mismatch", `O id "${meta.id}" do meta.json precisa ser igual ao nome da pasta "${dir}".`);
  }
  if (meta.minPlayers !== undefined && meta.maxPlayers !== undefined && meta.minPlayers > meta.maxPlayers) {
    error("meta_players", `minPlayers (${meta.minPlayers}) é maior que maxPlayers (${meta.maxPlayers}).`);
  }
  if (!publishing) return;
  // Publishing (PR to the repository): the whole manual becomes public, so the license must allow it.
  if (meta.publisher === undefined) {
    error("meta_publisher_missing", 'Falta "publisher" no meta.json: o nome da editora do manual.');
  }
  if (meta.license === undefined) {
    const options = MANUAL_LICENSES.filter((l) => l !== "local").join(", ");
    error("meta_license_missing", `Falta "license" no meta.json. Use uma destas: ${options}.`);
  } else if (meta.license === "local") {
    error(
      "meta_license_local",
      'A licença "local" é só para uso no seu computador: manual sem licença não entra no repositório.',
    );
  }
}

/** Splits the lines and marks what isn't manual text (front matter and code blocks). */
function toLines(md: string): Line[] {
  const raw = md.split(/\r?\n/);
  const lines: Line[] = raw.map((text, i) => ({ n: i + 1, text, skip: false }));
  let i = 0;
  if (raw[0]?.trim() === "---") {
    const close = raw.findIndex((t, j) => j > 0 && t.trim() === "---");
    if (close > 0) {
      for (; i <= close; i++) lines[i]!.skip = true;
    }
  }
  let inFence = false;
  for (; i < lines.length; i++) {
    const l = lines[i]!;
    if (/^\s*```/.test(l.text)) {
      inFence = !inFence;
      l.skip = true;
    } else if (inFence) {
      l.skip = true;
    }
  }
  return lines;
}

/**
 * Manual pages: from the `<!-- p. N -->` markers or, if there are none, from the headings
 * `## Seção (p. N)`. Checks the marker order.
 */
function collectPages(
  lines: Line[],
  error: (code: LintCode, message: string, line?: number) => void,
  warning: (code: LintCode, message: string, line?: number) => void,
): number[] {
  const markers = lines
    .filter((l) => !l.skip)
    .flatMap((l) => {
      const m = PAGE_MARKER.exec(l.text.trim());
      return m ? [{ page: Number(m[1]), line: l.n }] : [];
    });

  if (markers.length > 0) {
    let prev: number | undefined;
    for (const { page, line } of markers) {
      if (prev !== undefined && page <= prev) {
        error("page_order", `Página ${page} depois da página ${prev}: as páginas precisam crescer.`, line);
      } else if (prev !== undefined && page > prev + 1) {
        const gap = page - 1 === prev + 1 ? `${prev + 1}` : `${prev + 1} a ${page - 1}`;
        warning("page_skipped", `Faltam as páginas ${gap} (ok se forem capa, arte ou propaganda).`, line);
      }
      if (prev === undefined || page > prev) prev = page;
    }
    return unique(markers.map((m) => m.page));
  }

  const fromHeadings = lines.filter((l) => !l.skip).flatMap((l) => {
    const m = HEADING_PAGE.exec(l.text);
    return m ? [Number(m[1])] : [];
  });
  if (fromHeadings.length === 0) {
    warning("pages_missing", "Nenhuma página encontrada: o bot não vai conseguir citar páginas.");
  }
  return unique(fromHeadings);
}

/** `- **[a]**, **[b]**: descrição (p. 1, 2)` → names, description and pages; null if out of format. */
function parseEntry(line: string): { names: string[]; description: string; pages: number[] } | null {
  const body = line.replace(/^[-*]\s+/, "");
  const sep = body.indexOf("**:");
  if (sep < 0) return null;
  const prefix = body.slice(0, sep + 2);
  const description = body.slice(sep + 3).trim();
  const names = [...prefix.matchAll(BOLD_NAME)].map((m) => m[1]!.trim());
  const leftover = prefix.replace(BOLD_NAME, "");
  if (names.length === 0 || description === "" || !/^[\s,/e]*$/.test(leftover)) return null;

  const pageMatch = /\(p\.\s*([\d\s,–-]+)\)\s*$/.exec(description);
  const pages = pageMatch ? expandPages(pageMatch[1]!) : [];
  return { names, description, pages };
}

/** "7, 8, 17" or "7–9" → [7, 8, 17] / [7, 8, 9]. */
function expandPages(list: string): number[] {
  return list
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)
    .flatMap((p) => {
      const range = /^(\d+)\s*[–-]\s*(\d+)$/.exec(p);
      if (range) {
        const [a, b] = [Number(range[1]), Number(range[2])];
        return a <= b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a, b];
      }
      return /^\d+$/.test(p) ? [Number(p)] : [];
    });
}

function isValidName(name: string): boolean {
  return /\p{L}/u.test(name) && NAME_CHARS.test(name);
}

function normalize(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function stripInlineCode(text: string): string {
  return text.replace(/`[^`]*`/g, "");
}

function unique(list: number[]): number[] {
  return [...new Set(list)];
}
