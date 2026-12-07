import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/brand/site-footer.stories";
import { renderStory } from "../../helpers/render-story";
import { REPO_URL } from "@/lib/ui/site";

// F10 footer: "Código aberto" (GitHub) and "Apoie o projeto" (donation link, optional:
// it only shows up when an address is configured).

describe("SiteFooter", () => {
  it("é o rodapé da página (contentinfo) com o link do código aberto, em nova aba", async () => {
    await renderStory(S.SemDoacao, meta);
    const footer = screen.getByRole("contentinfo");
    const repo = within(footer).getByRole("link", { name: /código aberto/i });
    expect(REPO_URL).toBe("https://github.com/RafaelNAIP/EasyBoardGame");
    expect(repo).toHaveAttribute("href", REPO_URL);
    expect(repo).toHaveAttribute("target", "_blank");
    expect(repo).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("sem endereço de doação: o código aberto aparece e o 'Apoie o projeto' não", async () => {
    await renderStory(S.SemDoacao, meta);
    expect(screen.getByRole("link", { name: /código aberto/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /apoie o projeto/i })).toBeNull();
  });

  it("com endereço de doação: 'Apoie o projeto' aponta para ele, em nova aba", async () => {
    await renderStory(S.ComDoacao, meta);
    const donate = within(screen.getByRole("contentinfo")).getByRole("link", { name: /apoie o projeto/i });
    expect(donate).toHaveAttribute("href", "https://exemplo.org/apoie");
    expect(donate).toHaveAttribute("target", "_blank");
    expect(donate).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("avisa que os manuais pertencem às editoras", async () => {
    await renderStory(S.SemDoacao, meta);
    expect(screen.getByRole("contentinfo")).toHaveTextContent(/manuais pertencem às editoras/i);
  });

  it("fica no fim da tela mesmo com pouco conteúdo (body em coluna + mt-auto)", async () => {
    await renderStory(S.SemDoacao, meta);
    expect(screen.getByRole("contentinfo")).toHaveClass("mt-auto");
  });

  it("respeita a área segura do iPhone embaixo", async () => {
    await renderStory(S.SemDoacao, meta);
    expect(screen.getByRole("contentinfo").className).toMatch(/safe-area-inset-bottom/);
  });
});

describe("SiteFooter · privacidade (Fase M)", () => {
  it("link 'Privacidade' para a página do site, na mesma aba", async () => {
    await renderStory(S.SemDoacao, meta);
    const link = within(screen.getByRole("navigation", { name: "Projeto" })).getByRole("link", { name: "Privacidade" });
    expect(link).toHaveAttribute("href", "/pt-BR/privacidade");
    expect(link).not.toHaveAttribute("target");
  });

  it("em inglês: 'Privacy' em /en/privacidade", async () => {
    await renderStory(S.EmIngles, meta);
    expect(screen.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/en/privacidade");
  });
});

describe("SiteFooter · em inglês", () => {
  it("links e aviso em inglês, com os mesmos endereços", async () => {
    await renderStory(S.EmIngles, meta);
    const footer = screen.getByRole("contentinfo");
    expect(within(footer).getByRole("navigation", { name: "Project" })).toBeInTheDocument();
    expect(within(footer).getByRole("link", { name: "Open source on GitHub" })).toHaveAttribute("href", REPO_URL);
    expect(within(footer).getByRole("link", { name: "Support the project" })).toHaveAttribute(
      "href",
      "https://exemplo.org/apoie",
    );
    expect(footer).toHaveTextContent("Rulebooks belong to each game’s publisher.");
    expect(footer).not.toHaveTextContent(/editoras/);
  });
});
