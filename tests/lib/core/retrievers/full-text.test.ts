import { describe, expect, it, vi } from "vitest";
import { FullTextRetriever } from "@/lib/core/retrievers/full-text";
import { GameNotFoundError, ManualInvalidError } from "@/lib/core/errors";
import { MemoryManualStore } from "../../../helpers/memory-manual-store";

// "Dirty" text on purpose: BOM, leading/trailing spaces, CRLF, final blank line.
// Any trim/normalization changes the bytes and breaks the prompt cache.
const MANUAL = "﻿  # Jogo\r\n\r\n## 1. Objetivo (p. 2)\r\nVence quem tiver mais [PV].  \n\n";

function retrieverWith(files: Record<string, Record<string, string>>) {
  return new FullTextRetriever(new MemoryManualStore(files));
}

describe("FullTextRetriever", () => {
  it("devolve um único chunk com o clean.md inteiro", async () => {
    const r = retrieverWith({ azul: { "clean.md": "# Azul\nRegras." } });
    await expect(r.getContext("como jogo?", "azul")).resolves.toEqual([
      { id: "azul#full", gameId: "azul", text: "# Azul\nRegras.", source: "Manual completo" },
    ]);
  });

  it("lê o manual do jogo pedido, não de outro", async () => {
    const r = retrieverWith({
      azul: { "clean.md": "manual do azul" },
      zebra: { "clean.md": "manual da zebra" },
    });
    const [chunk] = await r.getContext("?", "zebra");
    expect(chunk).toEqual({
      id: "zebra#full",
      gameId: "zebra",
      text: "manual da zebra",
      source: "Manual completo",
    });
  });

  it("ignora a pergunta (mesma saída para perguntas diferentes)", async () => {
    const r = retrieverWith({ azul: { "clean.md": MANUAL } });
    const a = await r.getContext("Posso comprar e jogar no mesmo turno?", "azul");
    const b = await r.getContext("", "azul");
    const c = await r.getContext("pergunta sem relação nenhuma com o jogo", "azul");
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it("não altera o texto do manual (nenhum trim/normalização)", async () => {
    const r = retrieverWith({ azul: { "clean.md": MANUAL } });
    const [chunk] = await r.getContext("?", "azul");
    expect(chunk?.text).toBe(MANUAL);
  });

  it("não inclui score no chunk (o full-text não ranqueia)", async () => {
    const r = retrieverWith({ azul: { "clean.md": "x" } });
    const [chunk] = await r.getContext("?", "azul");
    expect(chunk).not.toHaveProperty("score");
  });

  it("lança GameNotFoundError se o jogo não existir", async () => {
    const r = retrieverWith({});
    const err = await r.getContext("?", "fantasma").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GameNotFoundError);
    expect(err).toMatchObject({ gameId: "fantasma" });
  });

  it("lança GameNotFoundError se a pasta existir mas clean.md não", async () => {
    const r = retrieverWith({ azul: { "meta.json": "{}" } });
    const err = await r.getContext("?", "azul").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GameNotFoundError);
    expect(err).toMatchObject({ gameId: "azul" });
  });

  it("não tenta ler clean.md quando ele não existe", async () => {
    const store = new MemoryManualStore({ azul: {} });
    const readSpy = vi.spyOn(store, "readFile");
    await expect(new FullTextRetriever(store).getContext("?", "azul")).rejects.toBeInstanceOf(
      GameNotFoundError,
    );
    expect(readSpy).not.toHaveBeenCalled();
  });

  it("lança ManualInvalidError se clean.md estiver vazio", async () => {
    const r = retrieverWith({ azul: { "clean.md": "" } });
    const err = await r.getContext("?", "azul").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ManualInvalidError);
    expect(err).toMatchObject({ gameId: "azul" });
  });

  it("lança ManualInvalidError se clean.md tiver só espaços e quebras de linha", async () => {
    const r = retrieverWith({ azul: { "clean.md": "  \r\n\t\n  " } });
    await expect(r.getContext("?", "azul")).rejects.toBeInstanceOf(ManualInvalidError);
  });

  it("propaga erros de leitura do store", async () => {
    const store = new MemoryManualStore({ azul: { "clean.md": "x" } });
    const boom = new Error("disco falhou");
    vi.spyOn(store, "readFile").mockRejectedValue(boom);
    await expect(new FullTextRetriever(store).getContext("?", "azul")).rejects.toBe(boom);
  });
});
