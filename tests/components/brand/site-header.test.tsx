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

  it("mostra as ações (ex.: Entrar) dentro do cabeçalho, depois da marca", async () => {
    await renderStory(S.ComAcoes, meta);
    const banner = screen.getByRole("banner");
    const brand = within(banner).getByRole("link", { name: /EasyBoardGame/ });
    const action = within(banner).getByRole("button", { name: "Entrar" });
    expect(brand.compareDocumentPosition(action) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
