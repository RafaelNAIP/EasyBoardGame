import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lintManual } from "@/lib/core/manual-lint";
import { MANUAL_FILES } from "@/lib/core/ports";

const ROOT = path.resolve(process.env.MANUALS_DIR ?? "manuais");

describe("manuais/ · outros nomes", () => {
  it("todas as listas opcionais presentes passam no mesmo validador do CLI", () => {
    const errors = readdirSync(ROOT, { withFileTypes: true }).filter(entry => entry.isDirectory()).flatMap(({ name }) => {
      const dir = path.join(ROOT, name);
      const namesFile = path.join(dir, MANUAL_FILES.otherNames);
      if (!existsSync(namesFile)) return [];
      const report = lintManual({
        dir: name,
        metaJson: readFileSync(path.join(dir, MANUAL_FILES.meta), "utf8"),
        cleanMd: readFileSync(path.join(dir, MANUAL_FILES.clean), "utf8"),
        otherNamesJson: readFileSync(namesFile, "utf8"),
      });
      return report.issues.filter(issue => issue.level === "error").map(issue => name + ": " + issue.message);
    });
    expect(errors).toEqual([]);
  });
});
