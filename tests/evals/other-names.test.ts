import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadCases } from "../../evals/gabarito";

let root: string;
let dir: string;
beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "rulebot-e3-"));
  dir = path.join(root, "jogo");
  mkdirSync(dir);
  writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ id: "jogo", name: "Jogo", manualVersion: "1", language: "pt-BR" }));
  writeFileSync(path.join(dir, "clean.md"), "# Jogo\n\n## Glossário de símbolos\n- **[moeda]**: círculo dourado. Recurso. (p. 1)\n\n## 1. Turno (p. 1)\nReceba [moeda].\n");
});
afterEach(() => { rmSync(root, { recursive: true, force: true }); });

describe("loadCases · E3", () => {
  it("uma lista válida não altera as perguntas nem as páginas conhecidas", () => {
    const before = loadCases(["jogo"], root);
    writeFileSync(path.join(dir, "outros-nomes.json"), '[{"termo":"moeda","nomes":["coin"]}]');
    expect(loadCases(["jogo"], root)).toEqual(before);
  });

  it("recusa arquivo inválido antes de iniciar as chamadas", () => {
    writeFileSync(path.join(dir, "outros-nomes.json"), "[]");
    expect(() => loadCases(["jogo"], root)).toThrow(/npm run validar jogo.*outros-nomes\.json/s);
  });
});
