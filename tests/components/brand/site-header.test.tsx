import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/brand/site-header.stories";
import { renderStory } from "../../helpers/render-story";

describe("SiteHeader", () => {
  it("mostra a marca EasyBoardGame como link para o catálogo", async () => {
    await renderStory(S.Default, meta);
    const link = screen.getByRole("link", { name: /EasyBoardGame/ });
    expect(link).toHaveAttribute("href", "/");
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
      expect(link).toHaveAttribute("href", "/tutorial");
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
