import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/catalog/game-grid.stories";
import { renderStory } from "../../helpers/render-story";

describe("GameGrid", () => {
  it("lista um item por jogo, na ordem recebida", async () => {
    await renderStory(S.TresJogos, meta);
    const list = screen.getByRole("list", { name: "Jogos disponíveis" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items.map((li) => within(li).getByRole("heading").textContent)).toEqual([
      "Azul",
      "Catan",
      "Jogo de Exemplo",
    ]);
  });

  // V3 (2026-12-10): version 1 "Caixas na prateleira" chosen by the user: 2 boxes per row on a phone.
  it("grid de caixas: 2 colunas no celular, 3 no tablet, 4 no desktop", async () => {
    await renderStory(S.TresJogos, meta);
    expect(screen.getByRole("list")).toHaveClass("grid", "grid-cols-2", "md:grid-cols-3", "lg:grid-cols-4");
    expect(screen.getByRole("list")).not.toHaveClass("grid-cols-1");
  });

  it("sem jogos → estado vazio, sem lista", async () => {
    await renderStory(S.Vazio, meta);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("Nenhum jogo no catálogo ainda")).toBeInTheDocument();
  });
});

describe("GameGrid · em inglês", () => {
  it("lista com rótulo em inglês e links /en/jogo/<id>", async () => {
    await renderStory(S.EmIngles, meta);
    const list = screen.getByRole("list", { name: "Available games" });
    expect(within(list).getAllByRole("link").map((a) => a.getAttribute("href"))).toEqual([
      "/en/jogo/azul",
      "/en/jogo/catan",
      "/en/jogo/exemplo",
    ]);
  });

  it("catálogo vazio é uma ficha com os dados no topo (V3)", async () => {
    const { container } = await renderStory(S.Vazio, meta);
    const icon = container.querySelector("[data-empty-state] > svg");
    expect(icon).toHaveClass("lucide-dices", "text-accent");
  });

  it("catálogo vazio em inglês", async () => {
    await renderStory(S.VazioEmIngles, meta);
    expect(screen.getByRole("heading", { name: "No games in the catalog yet" })).toBeInTheDocument();
    expect(screen.getByText("Rulebooks show up here as soon as they are added.")).toBeInTheDocument();
  });
});
