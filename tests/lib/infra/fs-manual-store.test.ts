import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { FsManualStore, PathOutsideRootError } from "@/lib/infra/fs-manual-store";

/**
 * Testes contra uma pasta temporária REAL:
 *
 *   <tmp>/
 *     manuais/                 ← root do store
 *       jogo-a/  meta.json, clean.md, subdir/
 *       jogo-b/  clean.md
 *       .oculta/ clean.md      ← diretório oculto (ignorado)
 *       solto.txt              ← arquivo na raiz (não é jogo)
 *     manuais-evil/segredo.txt ← irmão com nome parecido (pega checagem ingênua com startsWith)
 *     fora.txt                 ← fora da raiz
 */
let tmp: string;
let root: string;
let store: FsManualStore;

const CLEAN_A = "# Jogo A\r\n\r\nNão é permitido — ação “especial”.  \n\nÚltima linha sem quebra";

beforeEach(async () => {
  tmp = await mkdtemp(path.join(os.tmpdir(), "rulebot-store-"));
  root = path.join(tmp, "manuais");

  await mkdir(path.join(root, "jogo-a", "subdir"), { recursive: true });
  await writeFile(path.join(root, "jogo-a", "meta.json"), '{"id":"jogo-a"}', "utf8");
  await writeFile(path.join(root, "jogo-a", "clean.md"), CLEAN_A, "utf8");

  await mkdir(path.join(root, "jogo-b"));
  await writeFile(path.join(root, "jogo-b", "clean.md"), "B", "utf8");

  await mkdir(path.join(root, ".oculta"));
  await writeFile(path.join(root, ".oculta", "clean.md"), "x", "utf8");

  await writeFile(path.join(root, "solto.txt"), "não sou jogo", "utf8");

  await mkdir(path.join(tmp, "manuais-evil"));
  await writeFile(path.join(tmp, "manuais-evil", "segredo.txt"), "SEGREDO", "utf8");
  await writeFile(path.join(tmp, "fora.txt"), "FORA", "utf8");

  store = new FsManualStore(root);
});

afterEach(async () => {
  await rm(tmp, { recursive: true, force: true });
});

describe("FsManualStore.listGameDirs", () => {
  it("devolve só os diretórios visíveis da raiz (ignora arquivos e pastas ocultas)", async () => {
    const dirs = await store.listGameDirs();
    expect([...dirs].sort()).toEqual(["jogo-a", "jogo-b"]);
  });

  it("devolve [] quando a raiz existe mas está vazia", async () => {
    const vazia = path.join(tmp, "vazia");
    await mkdir(vazia);
    expect(await new FsManualStore(vazia).listGameDirs()).toEqual([]);
  });

  it("rejeita com ENOENT quando a raiz não existe (config errada não vira catálogo vazio)", async () => {
    const inexistente = new FsManualStore(path.join(tmp, "nao-existe"));
    await expect(inexistente.listGameDirs()).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("aceita raiz relativa resolvendo a partir do cwd", async () => {
    const relativa = path.relative(process.cwd(), root);
    const dirs = await new FsManualStore(relativa).listGameDirs();
    expect([...dirs].sort()).toEqual(["jogo-a", "jogo-b"]);
  });
});

describe("FsManualStore.readFile", () => {
  it("lê o arquivo em utf-8 sem alterar nenhum byte (CRLF, espaços, acentos, sem \\n final)", async () => {
    expect(await store.readFile("jogo-a", "clean.md")).toBe(CLEAN_A);
  });

  it("lê arquivos de jogos diferentes sem misturar", async () => {
    expect(await store.readFile("jogo-b", "clean.md")).toBe("B");
    expect(await store.readFile("jogo-a", "meta.json")).toBe('{"id":"jogo-a"}');
  });

  it("rejeita com ENOENT quando o arquivo não existe", async () => {
    await expect(store.readFile("jogo-b", "meta.json")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("rejeita com ENOENT quando o jogo não existe", async () => {
    await expect(store.readFile("nao-existe", "clean.md")).rejects.toMatchObject({ code: "ENOENT" });
  });

  it("bloqueia gameId com traversal (../)", async () => {
    await expect(store.readFile("..", "fora.txt")).rejects.toBeInstanceOf(PathOutsideRootError);
  });

  it("bloqueia fileName com traversal", async () => {
    await expect(store.readFile("jogo-a", "../../fora.txt")).rejects.toBeInstanceOf(
      PathOutsideRootError,
    );
  });

  it("bloqueia pasta irmã com prefixo igual ao da raiz (manuais-evil)", async () => {
    await expect(store.readFile("..", "manuais-evil/segredo.txt")).rejects.toBeInstanceOf(
      PathOutsideRootError,
    );
  });

  it("bloqueia fileName absoluto", async () => {
    const absoluto = path.join(tmp, "fora.txt");
    await expect(store.readFile("jogo-a", absoluto)).rejects.toBeInstanceOf(PathOutsideRootError);
  });

  it("bloqueia apontar para a própria raiz", async () => {
    await expect(store.readFile(".", ".")).rejects.toBeInstanceOf(PathOutsideRootError);
  });
});

describe("FsManualStore.exists", () => {
  it("true para arquivo existente", async () => {
    expect(await store.exists("jogo-a", "clean.md")).toBe(true);
    expect(await store.exists("jogo-b", "clean.md")).toBe(true);
  });

  it("false para arquivo inexistente em jogo existente", async () => {
    expect(await store.exists("jogo-b", "meta.json")).toBe(false);
  });

  it("false para jogo inexistente", async () => {
    expect(await store.exists("nao-existe", "clean.md")).toBe(false);
  });

  it("false para diretório (só arquivos contam)", async () => {
    expect(await store.exists("jogo-a", "subdir")).toBe(false);
  });

  it("false (sem lançar) para traversal, mesmo que o alvo exista fora da raiz", async () => {
    expect(await store.exists("..", "fora.txt")).toBe(false);
    expect(await store.exists("..", "manuais-evil/segredo.txt")).toBe(false);
    expect(await store.exists("jogo-a", path.join(tmp, "fora.txt"))).toBe(false);
  });
});
