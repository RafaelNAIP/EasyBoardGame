import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/brand/site-header.stories";
import { renderStory } from "../../helpers/render-story";

describe("SiteHeader", () => {
  it("mostra a marca EasyBoardGame como link para o catálogo", async () => {
    await renderStory(S.Default, meta);
    const link = screen.getByRole("link", { name: /EasyBoardGame/ });
    expect(link).toHaveAttribute("href", "/pt-BR");
  });

  it("é o landmark de cabeçalho da página", async () => {
    await renderStory(S.Default, meta);
    expect(screen.getByRole("banner")).toBeInTheDocument();
  });

  it("não exibe o nome interno RuleBot", async () => {
    await renderStory(S.Default, meta);
    expect(screen.getByRole("banner")).toHaveTextContent("EasyBoardGame");
    expect(screen.queryByText(/RuleBot/)).toBeNull();
  });

  it("tem o link 'Adicionar um jogo' para o tutorial, sempre (com ou sem ações)", async () => {
    for (const story of [S.Default, S.ComAcoes]) {
      const { unmount } = await renderStory(story, meta);
      const link = within(screen.getByRole("banner")).getByRole("link", { name: "Adicionar um jogo" });
      expect(link).toHaveAttribute("href", "/pt-BR/tutorial");
      unmount();
    }
  });

  it("o link do tutorial vem antes das ações (a conta fica no canto)", async () => {
    await renderStory(S.ComAcoes, meta);
    const banner = screen.getByRole("banner");
    const link = within(banner).getByRole("link", { name: "Adicionar um jogo" });
    const action = within(banner).getByRole("button", { name: "Entrar" });
    expect(link.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("mostra as ações (ex.: Entrar) dentro do cabeçalho, depois da marca", async () => {
    await renderStory(S.ComAcoes, meta);
    const banner = screen.getByRole("banner");
    const brand = within(banner).getByRole("link", { name: /EasyBoardGame/ });
    const action = within(banner).getByRole("button", { name: "Entrar" });
    expect(brand.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe("SiteHeader · idiomas", () => {
  it("em inglês: marca leva a /en e 'Add a game' a /en/tutorial", async () => {
    await renderStory(S.EmIngles, meta);
    const banner = screen.getByRole("banner");
    expect(within(banner).getByRole("link", { name: /EasyBoardGame/ })).toHaveAttribute("href", "/en");
    expect(within(banner).getByRole("link", { name: "Add a game" })).toHaveAttribute("href", "/en/tutorial");
    expect(within(banner).queryByRole("link", { name: "Adicionar um jogo" })).toBeNull();
  });

  it("em português, o seletor oferece 'English', escrito em inglês e marcado como inglês", async () => {
    await renderStory(S.Default, meta);
    const nav = screen.getByRole("navigation", { name: "Idioma" });
    const english = within(nav).getByRole("link", { name: "English" });
    expect(english).toHaveAttribute("href", "/en");
    expect(english).toHaveAttribute("lang", "en");
    expect(english).toHaveAttribute("hreflang", "en");
    expect(within(nav).queryByRole("link", { name: "Português" })).toBeNull();
  });

  it("em inglês, o seletor oferece 'Português'", async () => {
    await renderStory(S.EmIngles, meta);
    const nav = screen.getByRole("navigation", { name: "Language" });
    const pt = within(nav).getByRole("link", { name: "Português" });
    expect(pt).toHaveAttribute("href", "/pt-BR");
    expect(pt).toHaveAttribute("lang", "pt-BR");
    expect(pt).toHaveAttribute("hreflang", "pt-BR");
  });

  it("trocar de idioma mantém a página (tutorial → /en/tutorial)", async () => {
    await renderStory(S.NoTutorial, meta);
    expect(screen.getByRole("link", { name: "English" })).toHaveAttribute("href", "/en/tutorial");
  });
});
