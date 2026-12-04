import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/catalog/game-card.stories";
import { renderStory } from "../../helpers/render-story";

describe("GameCard", () => {
  it("o card inteiro é um link para /<idioma>/jogo/<id> com o nome do jogo", async () => {
    await renderStory(S.Completo, meta);
    const link = screen.getByRole("link", { name: /Azul/ });
    expect(link).toHaveAttribute("href", "/pt-BR/jogo/azul");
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

describe("GameCard · em inglês", () => {
  it("link para /en/jogo/<id>, jogadores e duração em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    expect(screen.getByRole("link", { name: /Azul/ })).toHaveAttribute("href", "/en/jogo/azul");
    expect(screen.getByText("2–4 players")).toBeInTheDocument();
    expect(screen.getByText("45 min")).toBeInTheDocument();
  });

  it.each([
    [{ minPlayers: 1, maxPlayers: 1 }, "1 player"],
    [{ minPlayers: 2, maxPlayers: 2 }, "2 players"],
    [{ minPlayers: 3 }, "3+ players"],
    [{ maxPlayers: 1 }, "up to 1 player"],
    [{ maxPlayers: 4 }, "up to 4 players"],
  ])("formata jogadores %o", async (players, text) => {
    await renderStory(S.EmIngles, meta, {
      game: { id: "x", name: "X", manualVersion: "1", language: "en", ...players },
    });
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
