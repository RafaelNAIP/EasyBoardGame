import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

// Phase L: the card says which language the rulebook is in (meta.json `language`), in the
// site language. The bot answers in the question's language either way.
describe("GameCard · idioma do manual", () => {
  const game = (language: string) => ({ id: "x", name: "X", manualVersion: "1", language });

  it("em português: 'Manual em português (Brasil)'", async () => {
    await renderStory(S.Completo, meta);
    expect(screen.getByText("Manual em português (Brasil)")).toBeInTheDocument();
  });

  it("em português, manual em inglês: 'Manual em inglês'", async () => {
    await renderStory(S.Completo, meta, { game: game("en") });
    expect(screen.getByText("Manual em inglês")).toBeInTheDocument();
  });

  it("em inglês: 'Rulebook in Brazilian Portuguese' e 'Rulebook in English'", async () => {
    const { unmount } = await renderStory(S.EmIngles, meta);
    expect(screen.getByText("Rulebook in Brazilian Portuguese")).toBeInTheDocument();
    unmount();
    await renderStory(S.EmIngles, meta, { game: game("en") });
    expect(screen.getByText("Rulebook in English")).toBeInTheDocument();
  });

  it("código de idioma inválido não quebra o card: mostra o código", async () => {
    await renderStory(S.Completo, meta, { game: game("pt_BR!") });
    expect(screen.getByRole("heading", { name: "X" })).toBeInTheDocument();
    expect(screen.getByText("Manual em pt_BR!")).toBeInTheDocument();
  });

  it("o idioma também aparece no card só com campos obrigatórios", async () => {
    await renderStory(S.SoObrigatorios, meta);
    expect(screen.getByText("Manual em português (Brasil)")).toBeInTheDocument();
  });
});

/** jsdom keeps "#rrggbb" when the value has var(), and turns it into rgb() otherwise. */
function hasColor(css: string, hex: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return css.toLowerCase().includes(hex.toLowerCase()) || css.includes(`rgb(${r}, ${g}, ${b})`);
}

describe("GameCard · capa gerada (Fase V)", () => {
  it("com coverColors: capa decorativa em degradê com as cores do manual, sem ícone", async () => {
    const { container } = await renderStory(S.ComCoresDoManual, meta);
    const cover = container.querySelector("[data-cover]");
    expect(cover).not.toBeNull();
    expect(cover).toHaveAttribute("aria-hidden", "true");
    const bg = (cover as HTMLElement).style.backgroundImage;
    expect(bg).toContain("linear-gradient");
    expect(hasColor(bg, "#e8862c")).toBe(true);
    expect(hasColor(bg, "#2f6fb3")).toBe(true);
    expect(cover!.querySelector("svg")).toBeNull();
  });

  it("uma cor só: degradê da cor para a madeira do card", async () => {
    const { container } = await renderStory(S.ComCoresDoManual, meta, {
      game: { id: "uma", name: "Uma", manualVersion: "1", language: "pt-BR", coverColors: ["#2f6fb3"] },
    });
    const bg = (container.querySelector("[data-cover]") as HTMLElement).style.backgroundImage;
    expect(hasColor(bg, "#2f6fb3")).toBe(true);
    expect(bg).toContain("var(--card)");
  });

  it("sem coverColors: capa com as cores do tema (nenhuma cor literal)", async () => {
    const { container } = await renderStory(S.SoObrigatorios, meta);
    const cover = container.querySelector("[data-cover]") as HTMLElement;
    expect(cover).not.toBeNull();
    expect(cover.style.backgroundImage).toBe("");
    expect(cover.className).toMatch(/from-secondary/);
  });

  it("a capa não muda o nome acessível do link", async () => {
    await renderStory(S.ComCoresDoManual, meta);
    expect(screen.getByRole("link", { name: /^6: Siege/ })).toBeInTheDocument();
  });
});

// Phase V · V3: version 1 "Caixas na prateleira" (chosen 2026-12-10). The cover is the game box,
// with the name printed on it over a band of the theme's dark wood (tokens only, AA pair
// foreground/background); on a phone the card keeps only the box, players and time.
describe("GameCard · caixa na prateleira (V3)", () => {
  it("o nome fica impresso na caixa, junto da capa, e continua um título acessível", async () => {
    const { container } = await renderStory(S.ComCoresDoManual, meta);
    const box = container.querySelector("[data-box]");
    expect(box).not.toBeNull();
    expect(box!.querySelector("[data-cover]")).not.toBeNull();
    const title = screen.getByRole("heading", { name: /^6: Siege/ });
    expect(box!.contains(title)).toBe(true);
    // The decorative cover is aria-hidden: the title must not be inside it.
    expect(box!.querySelector("[data-cover]")!.contains(title)).toBe(false);
  });

  it("o nome em creme sobre uma faixa da madeira escura do tema (sem cor literal)", async () => {
    const { container } = await renderStory(S.ComCoresDoManual, meta);
    const title = screen.getByRole("heading", { name: /^6: Siege/ });
    expect(title).toHaveClass("text-foreground");
    const band = container.querySelector("[data-band]");
    expect(band).not.toBeNull();
    expect(band).toHaveAttribute("aria-hidden", "true");
    expect(band!.className).toMatch(/\bbg-gradient-to-t\b/);
    expect(band!.className).toMatch(/\bfrom-background\/90\b/);
    expect(container.innerHTML).not.toMatch(/\b(text|from|bg)-(white|black)\b/);
  });

  it("caixa em pé no celular (4:5) e deitada a partir do tablet (4:3)", async () => {
    const { container } = await renderStory(S.ComCoresDoManual, meta);
    expect(container.querySelector("[data-box]")).toHaveClass("aspect-[4/5]", "md:aspect-[4/3]");
  });

  it("no celular só a caixa, jogadores e tempo: descrição e idioma do manual aparecem a partir do tablet", async () => {
    await renderStory(S.Completo, meta);
    const desc = screen.getByText("Monte o mosaico mais bonito do palácio.");
    expect(desc).toHaveClass("hidden", "md:line-clamp-2");
    const language = screen.getByText("Manual em português (Brasil)").closest("[data-language]");
    expect(language).not.toBeNull();
    expect(language).toHaveClass("hidden", "md:flex");
    expect(screen.getByText("2–4 jogadores").closest("[data-language]")).toBeNull();
  });
});

// Phase C5: a button inside a link is invalid HTML and breaks screen readers, so the star is a
// sibling of the title link, which is stretched over the card to keep the whole card clickable.
describe("GameCard · estrela (Fase C5)", () => {
  it("sem a prop favorite (login desligado): não há estrela", async () => {
    await renderStory(S.Completo, meta);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("estrela é um botão fora do link, com rótulo fixo e aria-pressed=false", async () => {
    await renderStory(S.ComEstrela, meta);
    const star = screen.getByRole("button", { name: "Favoritar Azul" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    expect(star.closest("a")).toBeNull();
    expect(screen.getByRole("link", { name: "Azul" }).contains(star)).toBe(
      false,
    );
  });

  it("favoritado: aria-pressed=true, mesmo rótulo", async () => {
    await renderStory(S.Favoritado, meta);
    expect(
      screen.getByRole("button", { name: "Favoritar Azul" }),
    ).toHaveAttribute("aria-pressed", "true");
  });

  it("clicar na estrela chama onToggle uma vez", async () => {
    const onToggle = vi.fn();
    await renderStory(S.ComEstrela, meta, {
      favorite: { pressed: false, onToggle },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Favoritar Azul" }),
    );
    expect(onToggle).toHaveBeenCalledOnce();
  });

  it("com estrela, o link continua indo para o jogo e tem só o nome como rótulo", async () => {
    await renderStory(S.ComEstrela, meta);
    expect(screen.getByRole("link", { name: "Azul" })).toHaveAttribute(
      "href",
      "/pt-BR/jogo/azul",
    );
  });

  it("o link cobre o card inteiro (pseudo-elemento esticado) e a estrela fica por cima", async () => {
    await renderStory(S.ComEstrela, meta);
    expect(screen.getByRole("link", { name: "Azul" }).className).toMatch(
      /after:absolute/,
    );
    expect(screen.getByRole("link", { name: "Azul" }).className).toMatch(
      /after:inset-0/,
    );
    expect(
      screen.getByRole("button", { name: "Favoritar Azul" }).className,
    ).toMatch(/\bz-10\b/);
  });

  it("em inglês: 'Favorite Azul'", async () => {
    await renderStory(S.ComEstrelaEmIngles, meta);
    expect(
      screen.getByRole("button", { name: "Favorite Azul" }),
    ).toHaveAttribute("aria-pressed", "false");
  });
});
