import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getEmbeddingModel } from "@/lib/llm/embedding-provider";
import { EMBEDDING_MODEL } from "@/lib/llm/embeddings";

const ROOT = path.resolve(__dirname, "../../..");

describe("getEmbeddingModel", () => {
  it("devolve o modelo de embedding OpenAI configurado (text-embedding-3-small)", () => {
    // EmbeddingModel is `string | EmbeddingModelV2`; this adapter always returns the object form.
    const model = getEmbeddingModel("sk-teste") as { modelId: string; provider: string };
    expect(model.modelId).toBe(EMBEDDING_MODEL);
    expect(model.provider).toBe("openai.embedding");
  });
});

describe("embedding-provider fora do Next", () => {
  it("carrega no tsx puro (sem a condição react-server), como o scripts/buscar.ts", () => {
    // Plain node + tsx, like `npm run buscar`: no react-server condition, so `server-only` would throw.
    const out = execFileSync(
      process.execPath,
      ["--import", "tsx", "-e", 'import("./lib/llm/embedding-provider.ts").then((m) => console.log(typeof m.getEmbeddingModel))'],
      { cwd: ROOT, encoding: "utf8" },
    );
    expect(out.trim()).toBe("function");
  }, 30_000);

  it("não importa server-only", () => {
    const src = readFileSync(path.join(ROOT, "lib/llm/embedding-provider.ts"), "utf8");
    expect(src).not.toMatch(/import[^;]*["']server-only["']/);
  });
});

describe("SDK de provedor só nos dois arquivos de provedor", () => {
  const ALLOWED = new Set(["lib/llm/provider.ts", "lib/llm/embedding-provider.ts"]);
  const SDK = /from\s+["']@ai-sdk\/(anthropic|google|openai)["']/;

  function walk(dir: string): string[] {
    return readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return walk(full);
      return /\.(ts|tsx)$/.test(name) ? [full] : [];
    });
  }

  it("nenhum import de @ai-sdk/anthropic|google|openai em lib, app, components, scripts e evals", () => {
    const offenders = ["lib", "app", "components", "scripts", "evals"]
      .flatMap((d) => walk(path.join(ROOT, d)))
      .map((f) => path.relative(ROOT, f).split(path.sep).join("/"))
      .filter((rel) => !ALLOWED.has(rel))
      .filter((rel) => SDK.test(readFileSync(path.join(ROOT, rel), "utf8")));
    expect(offenders).toEqual([]);
  });
});
