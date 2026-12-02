import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lintManual } from "@/lib/core/manual-lint";

// Todo jogo de manuais/ precisa passar no validador (mesmas regras do `npm run validar`).
// No GitHub só existe o exemplo; na sua máquina entram também os manuais locais.
const ROOT = path.resolve(process.env.MANUALS_DIR ?? "manuais");
const games = readdirSync(ROOT).filter((d) => statSync(path.join(ROOT, d)).isDirectory());

describe("manuais/ · validador", () => {
  it("existe pelo menos um jogo", () => {
    expect(games.length).toBeGreaterThan(0);
  });

  it.each(games)("%s passa no validador sem erros", (id) => {
    const dir = path.join(ROOT, id);
    expect(existsSync(path.join(dir, "meta.json"))).toBe(true);
    expect(existsSync(path.join(dir, "clean.md"))).toBe(true);
    const report = lintManual({
      dir: id,
      metaJson: readFileSync(path.join(dir, "meta.json"), "utf8"),
      cleanMd: readFileSync(path.join(dir, "clean.md"), "utf8"),
    });
    const errors = report.issues
      .filter((i) => i.level === "error")
      .map((i) => `${i.line ? `linha ${i.line}: ` : ""}${i.message} [${i.code}]`);
    expect(errors).toEqual([]);
  });
});
