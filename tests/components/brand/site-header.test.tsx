import { describe, expect, it } from "vitest";
import userEvent from "@testing-library/user-event";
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

// V3 "Gaveta" (user's choice, 2026-12-10): on the phone the bar keeps the brand, the account and
// a menu button; "Adicionar um jogo" and the language move to a drawer. On the computer the bar
// stays as it was.
describe("SiteHeader · gaveta no celular (V3)", () => {
  const menuButton = () => within(screen.getByRole("banner")).getByRole("button", { name: /^(Mais opções|More options)$/ });
  const drawer = () => document.getElementById(menuButton().getAttribute("aria-controls")!)!;

  it("na barra, 'Adicionar um jogo' e o idioma só aparecem no computador", async () => {
    await renderStory(S.Default, meta);
    expect(screen.getByRole("link", { name: "Adicionar um jogo" })).toHaveClass("hidden", "md:flex");
    expect(screen.getByRole("navigation", { name: "Idioma" })).toHaveClass("hidden", "md:flex");
  });

  it("botão 'Mais opções' só no celular, fechado, depois das ações da conta", async () => {
    await renderStory(S.ComAcoes, meta);
    const button = menuButton();
    expect(button).toHaveClass("md:hidden");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-controls");
    const action = screen.getByRole("button", { name: "Entrar" });
    expect(action.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("abrir: a gaveta tem 'Adicionar um jogo' e os idiomas, com o atual marcado", async () => {
    await renderStory(S.Default, meta);
    await userEvent.click(menuButton());
    expect(menuButton()).toHaveAttribute("aria-expanded", "true");
    const box = drawer();
    expect(box).toHaveClass("md:hidden", "bg-card", "shadow-piece");
    expect(within(box).getByRole("link", { name: "Adicionar um jogo" })).toHaveAttribute("href", "/pt-BR/tutorial");
    const group = within(box).getByRole("group", { name: "Idioma" });
    const current = within(group).getByText("Português");
    expect(current).toHaveAttribute("aria-current", "true");
    expect(current.closest("a")).toBeNull();
    const english = within(group).getByRole("link", { name: "English" });
    expect(english).toHaveAttribute("href", "/en");
    expect(english).toHaveAttribute("lang", "en");
    expect(english).toHaveAttribute("hreflang", "en");
  });

  it("os ícones da gaveta são só enfeite", async () => {
    await renderStory(S.Default, meta);
    await userEvent.click(menuButton());
    const icons = [...drawer().querySelectorAll("svg")];
    expect(icons.length).toBeGreaterThanOrEqual(2);
    for (const icon of icons) expect(icon).toHaveAttribute("aria-hidden", "true");
  });

  it("Esc fecha a gaveta e devolve o foco ao botão", async () => {
    await renderStory(S.Default, meta);
    await userEvent.click(menuButton());
    // Focus inside the drawer first: Esc must bring it back to the button.
    within(drawer()).getByRole("link", { name: "Adicionar um jogo" }).focus();
    await userEvent.keyboard("{Escape}");
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
    expect(menuButton()).toHaveFocus();
    expect(screen.getAllByRole("link", { name: "Adicionar um jogo" })).toHaveLength(1);
  });

  it.each(["English", "Adicionar um jogo"])("escolher '%s' na gaveta fecha a gaveta", async (name) => {
    await renderStory(S.Default, meta);
    await userEvent.click(menuButton());
    await userEvent.click(within(drawer()).getByRole("link", { name }));
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("clicar de novo no botão fecha", async () => {
    await renderStory(S.Default, meta);
    await userEvent.click(menuButton());
    await userEvent.click(menuButton());
    expect(menuButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("em inglês: 'Language', 'English' marcado e 'Português' leva a /pt-BR", async () => {
    await renderStory(S.EmIngles, meta);
    await userEvent.click(menuButton());
    const group = within(drawer()).getByRole("group", { name: "Language" });
    expect(within(group).getByText("English")).toHaveAttribute("aria-current", "true");
    expect(within(group).getByRole("link", { name: "Português" })).toHaveAttribute("href", "/pt-BR");
    expect(within(drawer()).getByRole("link", { name: "Add a game" })).toHaveAttribute("href", "/en/tutorial");
  });

  it("no tutorial, o idioma da gaveta mantém a página", async () => {
    await renderStory(S.NoTutorial, meta);
    await userEvent.click(menuButton());
    expect(within(drawer()).getByRole("link", { name: "English" })).toHaveAttribute("href", "/en/tutorial");
  });
});

describe("SiteHeader · conta vinda do servidor", () => {
  it("repassa a conta inicial ao canto da conta: avatar na primeira pintura", async () => {
    await renderStory(S.Default, meta, {
      showAccount: true,
      initialAccount: { status: "signed-in", name: "Bia", image: null },
    });
    expect(screen.getByRole("button", { name: "Conta de Bia" })).toBeInTheDocument();
  });
});
