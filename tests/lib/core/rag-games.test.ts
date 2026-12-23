import { describe, expect, it, vi } from "vitest";
import { RAG_APPROVED_GAMES, ragGameRule } from "@/lib/core/rag-games";
import { RAG_MIN_MANUAL_CHARS } from "@/lib/core/limits";
import { MemoryManualStore } from "../../helpers/memory-manual-store";

// Stage 2 (approved by the user on 2026-12-23): RAG only for a manual above 45,000 characters, and only
// for a game that passed the evals in RAG. Everything else gets the whole manual.

const storeWith = (chars: number, id = "grande") => new MemoryManualStore({ [id]: { "clean.md": "x".repeat(chars) } });

describe("ragGameRule · quais jogos podem usar o RAG", () => {
  it("os valores combinados: 45 mil letras, e só o 6: Siege aprovado até agora", () => {
    expect(RAG_MIN_MANUAL_CHARS).toBe(45_000);
    expect(RAG_APPROVED_GAMES).toEqual(["rainbow-six-siege"]);
  });

  it.each([
    [45_000, false],
    [45_001, true],
  ])("jogo aprovado com %i letras → %s", async (chars, expected) => {
    expect(await ragGameRule(storeWith(chars), ["grande"])("grande")).toBe(expected);
  });

  it("manual enorme de jogo ainda não aprovado → manual inteiro, sem nem ler o arquivo", async () => {
    const store = storeWith(200_000);
    const read = vi.spyOn(store, "readFile");
    expect(await ragGameRule(store, ["outro"])("grande")).toBe(false);
    expect(read).not.toHaveBeenCalled();
  });

  it("sem lista, vale a lista dos aprovados", async () => {
    expect(await ragGameRule(storeWith(50_000, "rainbow-six-siege"))("rainbow-six-siege")).toBe(true);
    expect(await ragGameRule(storeWith(50_000))("grande")).toBe(false);
  });

  it("manual que não existe ou não abre → manual inteiro, sem lançar erro", async () => {
    expect(await ragGameRule(new MemoryManualStore({}), ["grande"])("grande")).toBe(false);
  });
});
