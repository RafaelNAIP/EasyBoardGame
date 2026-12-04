import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

// Phase L: no UI text hard-coded in components or pages; everything comes from the message
// catalogs (messages/*.json). Scans the TSX of components/ and app/ (stories excluded) for:
// - JSX text with letters (<p>Olá</p>);
// - text attributes (aria-label, placeholder, title, alt, label, description, check);
// - any other string literal that looks like a sentence (see looksLikeSentence). Tailwind
//   classes never have capitals or accents, so they don't trip it.

const ROOT = path.resolve(__dirname, "../..");
const TEXT_ATTRS = new Set(["aria-label", "placeholder", "title", "alt", "label", "description", "check"]);
/** Not translatable: the brand split in two colors and example key/model formats. */
const ALLOWED = new Set(["Easy", "BoardGame", "sk-ant-…", "claude-…", "use client", "EasyBoardGame"]);

function tsxFiles(dir: string): string[] {
  return readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) return tsxFiles(rel);
    return e.name.endsWith(".tsx") && !e.name.endsWith(".stories.tsx") ? [rel] : [];
  });
}

/**
 * Words with a capital letter or final punctuation ("Pergunte uma regra", "Fonte: x"), an accent,
 * or one word shouted/asked ("Copiado!"). Message keys ("emptyTitle", "step2.copyPrompt") and
 * key names ("Enter") have no spaces, so they don't count.
 */
function looksLikeSentence(text: string): boolean {
  if (/[À-ÿ…]/.test(text)) return true;
  if (/^\p{L}+[!?]$/u.test(text.trim())) return true;
  return /\p{L}\p{P}*\s+\p{L}/u.test(text) && (/\p{Lu}/u.test(text) || /[.?!:]\s*$/.test(text));
}

function isInsideClassName(node: ts.Node): boolean {
  for (let p = node.parent; p; p = p.parent) {
    if (ts.isJsxAttribute(p)) return p.name.getText() === "className";
    if (ts.isCallExpression(p) && ["cn", "clsx"].includes(p.expression.getText())) return true;
    if (ts.isVariableDeclaration(p)) return /Class$/.test(p.name.getText());
  }
  return false;
}

function findHardcodedText(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(path.join(ROOT, file), "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: string[] = [];
  const report = (node: ts.Node, text: string) => {
    const t = text.trim();
    if (ALLOWED.has(t)) return;
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    found.push(`${file.replaceAll("\\", "/")}:${line}: ${t.slice(0, 60)}`);
  };

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) return;
    if (ts.isJsxText(node) && /\p{L}/u.test(node.text)) report(node, node.text);
    else if (ts.isJsxAttribute(node) && TEXT_ATTRS.has(node.name.getText()) && node.initializer && ts.isStringLiteral(node.initializer)) {
      if (/\p{L}/u.test(node.initializer.text)) report(node, node.initializer.text);
      return;
    } else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && looksLikeSentence(node.text)) {
      if (!isInsideClassName(node) && !/^https?:\/\//.test(node.text)) report(node, node.text);
    } else if (ts.isTemplateExpression(node)) {
      // Each ${…} counts as a word: `Fonte: ${source}` reads as "Fonte: x".
      const parts = [node.head.text, ...node.templateSpans.map((s) => s.literal.text)].join("x");
      if (looksLikeSentence(parts) && !isInsideClassName(node)) report(node, node.getText().slice(1, -1));
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

describe("nenhum texto solto na interface", () => {
  const files = [...tsxFiles("components"), ...tsxFiles("app")];

  it("varre os componentes e as páginas", () => {
    expect(files.length).toBeGreaterThan(20);
    expect(files.some((f) => f.replaceAll("\\", "/").startsWith("app/[locale]/"))).toBe(true);
  });

  it("todo texto da tela vem dos catálogos de mensagens", () => {
    expect(files.flatMap(findHardcodedText)).toEqual([]);
  });

  it("o detector pega texto no JSX, em atributo e em frase solta (e ignora classes)", () => {
    const sample = path.join("tests", "ui", "__fixtures__", "hardcoded.tsx");
    expect(findHardcodedText(sample).map((l) => l.replace(/^.*?:\d+: /, ""))).toEqual([
      "Pergunte uma regra",
      "Fonte: ${source}",
      "Olá mundo",
      "Fechar",
    ]);
  });
});
