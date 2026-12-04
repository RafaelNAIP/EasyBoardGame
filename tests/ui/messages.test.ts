import { describe, expect, it } from "vitest";
import ptBR from "@/messages/pt-BR.json";
import en from "@/messages/en.json";
import { routing } from "@/i18n/routing";

// Phase L: every UI text lives in the message catalogs. Both languages must have exactly the
// same keys, no empty text, and the same ICU arguments ({name}) and rich-text tags (<code>),
// otherwise a screen breaks (or shows a raw key) in only one of the languages.

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === "string") out[path] = value;
    else Object.assign(out, flatten(value, path));
  }
  return out;
}

/** ICU argument names ({game}, {count, plural, …}) and rich-text tags (<code>), sorted. */
function placeholders(text: string): string[] {
  const args = [...text.matchAll(/\{\s*([A-Za-z_]\w*)\s*[,}]/g)].map((m) => `{${m[1]}}`);
  const tags = [...text.matchAll(/<([A-Za-z]\w*)>/g)].map((m) => `<${m[1]}>`);
  return [...new Set([...args, ...tags])].sort();
}

const catalogs = { "pt-BR": flatten(ptBR as Tree), en: flatten(en as Tree) };

describe("catálogos de mensagens", () => {
  it("existem para pt-BR e en, os idiomas do site, com pt-BR como padrão", () => {
    expect([...routing.locales]).toEqual(["pt-BR", "en"]);
    expect(routing.defaultLocale).toBe("pt-BR");
  });

  it("têm exatamente as mesmas chaves nos dois idiomas", () => {
    const pt = Object.keys(catalogs["pt-BR"]).sort();
    const eng = Object.keys(catalogs.en).sort();
    expect(pt.length).toBeGreaterThan(50);
    expect(eng).toEqual(pt);
  });

  it("nenhum texto vazio", () => {
    for (const [locale, flat] of Object.entries(catalogs)) {
      const empty = Object.entries(flat).filter(([, v]) => v.trim() === "").map(([k]) => `${locale}:${k}`);
      expect(empty).toEqual([]);
    }
  });

  it("cada chave usa os mesmos argumentos e tags nos dois idiomas", () => {
    const diffs = Object.keys(catalogs["pt-BR"])
      .filter((k) => k in catalogs.en)
      .filter((k) => placeholders(catalogs["pt-BR"][k]!).join() !== placeholders(catalogs.en[k]!).join());
    expect(diffs).toEqual([]);
  });

  it("o inglês é tradução de verdade: no máximo nomes próprios iguais ao português", () => {
    const same = Object.keys(catalogs["pt-BR"]).filter((k) => catalogs["pt-BR"][k] === catalogs.en[k]);
    // The language names in the switcher are written in their own language on purpose, and the
    // brand (EasyBoardGame) is the same everywhere.
    expect(same.filter((k) => !k.startsWith("localeSwitcher.names.") && !k.startsWith("brand."))).toEqual([]);
  });
});
