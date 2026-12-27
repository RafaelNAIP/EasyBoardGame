import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkUploads, isUploaded, parseVercelignore } from "@/scripts/deploy-files";

// F11: the CLI deploy uploads only what .vercelignore allows. These tests pin the allowlist
// semantics (same as .gitignore for the anchored patterns we use) and the real config file.
describe("parseVercelignore + isUploaded", () => {
  const rules = parseVercelignore(
    ["# comment", "", "/*", "!/app", "!/docs", "/docs/*", "!/docs/keep.md", "!/package.json"].join("\n"),
  );

  it("tudo fora da lista fica de fora", () => {
    expect(isUploaded("README.md", rules)).toBe(false);
    expect(isUploaded(".env.local", rules)).toBe(false);
    expect(isUploaded("tests/a.test.ts", rules)).toBe(false);
  });

  it("pasta liberada entra com tudo o que tem dentro", () => {
    expect(isUploaded("app/page.tsx", rules)).toBe(true);
    expect(isUploaded("app/[locale]/jogo/[id]/page.tsx", rules)).toBe(true);
    expect(isUploaded("package.json", rules)).toBe(true);
  });

  it("dentro de uma pasta liberada, só o arquivo liberado de novo", () => {
    expect(isUploaded("docs/keep.md", rules)).toBe(true);
    expect(isUploaded("docs/other.md", rules)).toBe(false);
  });

  it("o padrão ancorado não vale em subpastas", () => {
    expect(isUploaded("app/package.json", rules)).toBe(true);
    expect(isUploaded("lib/package.json", rules)).toBe(false);
  });

  it("pasta excluída não volta por regra de arquivo dentro dela", () => {
    const r = parseVercelignore("/*\n!/a/b.txt");
    expect(isUploaded("a/b.txt", r)).toBe(false);
  });

  it("* não atravessa pastas e o ponto é literal", () => {
    const r = parseVercelignore("/*\n!/a.ts");
    expect(isUploaded("a.ts", r)).toBe(true);
    expect(isUploaded("axts", r)).toBe(false);
    expect(isUploaded("x/a.ts", r)).toBe(false);
  });

  it("padrão sem barra no começo é recusado (aqui só usamos padrões ancorados)", () => {
    expect(() => parseVercelignore("/*\n!app")).toThrow(/ancorad/);
  });
});

describe("checkUploads", () => {
  it("lista sem problema", () => {
    expect(checkUploads(["package.json", "app/page.tsx", ".env.example"])).toEqual([]);
  });

  it("aponta segredo, resultado de eval e pastas locais", () => {
    expect(
      checkUploads([
        ".env",
        ".env.local",
        "lib/.env.production.local",
        "evals/results/run.json",
        ".vercel/project.json",
        "node_modules/x/index.js",
        "certs/key.pem",
        "certs/server.key",
      ]).map((p) => p.path),
    ).toEqual([
      ".env",
      ".env.local",
      "lib/.env.production.local",
      "evals/results/run.json",
      ".vercel/project.json",
      "node_modules/x/index.js",
      "certs/key.pem",
      "certs/server.key",
    ]);
  });

  it("cada problema diz o motivo", () => {
    expect(checkUploads([".env.local"])).toEqual([
      { path: ".env.local", reason: "arquivo de variáveis de ambiente (pode ter chave)" },
    ]);
  });
});

describe("o .vercelignore do projeto", () => {
  const rules = parseVercelignore(readFileSync(".vercelignore", "utf8"));
  const up = (p: string) => isUploaded(p, rules);

  it("leva o que o site precisa para compilar e rodar", () => {
    for (const p of [
      "package.json",
      "package-lock.json",
      "next.config.ts",
      "tsconfig.json",
      "postcss.config.mjs",
      "middleware.ts",
      "next-env.d.ts",
      "vercel.json",
      "app/[locale]/page.tsx",
      "app/api/chat/route.ts",
      "components/chat/chat-view.tsx",
      "lib/core/prompt.ts",
      "i18n/routing.ts",
      "messages/en.json",
      "docs/PROMPT-CLEAN-MD.md",
      "docs/PROMPT-CLEAN-MD.en.md",
      "manuais/exemplo/clean.md",
      "manuais/exemplo/meta.json",
      "manuais/rainbow-six-siege/clean.md",
      "manuais/rainbow-six-siege/meta.json",
      "manuais/dixit/clean.md",
      "manuais/dixit/meta.json",
      "manuais/coup/clean.md",
      "manuais/coup/meta.json",
      "manuais/splendor/clean.md",
      "manuais/splendor/meta.json",
      "manuais/century-rota-das-especiarias/clean.md",
      "manuais/century-rota-das-especiarias/meta.json",
      "manuais/carcassonne/clean.md",
      "manuais/carcassonne/meta.json",
      "manuais/sushi-go/clean.md",
      "manuais/sushi-go/meta.json",
      "manuais/fantasma-blitz/clean.md",
      "manuais/fantasma-blitz/meta.json",
      "manuais/ratzzia/clean.md",
      "manuais/ratzzia/meta.json",
      "manuais/azul/clean.md",
      "manuais/azul/meta.json",
      "manuais/ticket-to-ride/clean.md",
      "manuais/ticket-to-ride/meta.json",
      "manuais/plenus/clean.md",
      "manuais/plenus/meta.json",
      "manuais/salada-de-pontos/clean.md",
      "manuais/salada-de-pontos/meta.json",
      "manuais/nmbr-9/clean.md",
      "manuais/nmbr-9/meta.json",
      "manuais/a-ilha-proibida/clean.md",
      "manuais/a-ilha-proibida/meta.json",
    ]) {
      expect(up(p), p).toBe(true);
    }
  });

  it("deixa de fora segredos, testes, evals e outros manuais", () => {
    for (const p of [
      ".env",
      ".env.local",
      ".git/config",
      ".vercel/project.json",
      ".next/cache/x",
      "node_modules/next/package.json",
      "evals/results/revisao.md",
      "evals/runner.ts",
      "tests/lib/core/prompt.test.ts",
      ".storybook/main.ts",
      ".github/workflows/ci.yml",
      "docs/DESIGN.md",
      "docs/GLOSSARIO-R6-PENDENTE.md",
      "manuais/outro-jogo/clean.md",
      "manuais-fonte/outro-jogo/manual.pdf",
      "manuais-fonte/outro-jogo/duvidas.md",
      "PLANO.md",
    ]) {
      expect(up(p), p).toBe(false);
    }
  });
});

describe("vercel.json", () => {
  it("deploy só pela CLI: o push no GitHub não publica", () => {
    const config = JSON.parse(readFileSync("vercel.json", "utf8"));
    expect(config.git).toEqual({ deploymentEnabled: false });
  });
});
