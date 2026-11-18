import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/catalog/game-card.stories";
import { renderStory } from "../../helpers/render-story";

describe("GameCard", () => {
  it("o card inteiro é um link para /jogo/<id> com o nome do jogo", async () => {
    await renderStory(S.Completo, meta);
    const link = screen.getByRole("link", { name: /Azul/ });
    expect(link).toHaveAttribute("href", "/jogo/azul");
  });

  it("nome como título, descrição, jogadores e duração", async () => {
    await renderStory(S.Completo, meta);
    expect(screen.getByRole("heading", { name: "Azul" })).toBeInTheDocument();
    expect(screen.getByText("Monte o mosaico mais bonito do palácio.")).toBeInTheDocument();
    expect(screen.getByText("2–4 jogadores")).toBeInTheDocument();
    expect(screen.getByText("45 min")).toBeInTheDocument();
  });

  it("só com campos obrigatórios: sem jogadores, duração nem descrição", async () => {
    await renderStory(S.SoObrigatorios, meta);
    expect(screen.getByRole("heading", { name: "Jogo de Exemplo" })).toBeInTheDocument();
    expect(screen.queryByText(/jogador/)).toBeNull();
    expect(screen.queryByText(/min$/)).toBeNull();
  });

  it.each([
    [S.NumeroFixoDeJogadores, "2 jogadores"],
    [S.SoMinimo, "3+ jogadores"],
    [S.SoMaximo, "até 4 jogadores"],
  ])("formata jogadores: %#", async (story, text) => {
    await renderStory(story, meta);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it("1 jogador no singular", async () => {
    await renderStory(S.NumeroFixoDeJogadores, meta, {
      game: { id: "solo", name: "Solo", manualVersion: "1", language: "pt-BR", minPlayers: 1, maxPlayers: 1 },
    });
    expect(screen.getByText("1 jogador")).toBeInTheDocument();
  });
});
