import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/chat/citation.stories";
import { renderStory } from "../../helpers/render-story";

describe("Citation", () => {
  it("mostra o rótulo curto e expõe a fonte completa (title + leitor de tela)", async () => {
    await renderStory(S.SecaoEPagina, meta);
    const badge = screen.getByText("§3.1 · p. 3");
    const el = badge.closest("[title]");
    expect(el).toHaveAttribute("title", "Fonte: 3. Turno, 3.1 Comprar, p. 3");
    expect(screen.getByLabelText("Fonte: 3. Turno, 3.1 Comprar, p. 3")).toBeInTheDocument();
  });

  it("usa o token accent (selo vanilla)", async () => {
    await renderStory(S.SecaoEPagina, meta);
    expect(screen.getByLabelText(/^Fonte:/).className).toMatch(/\btext-accent\b|\bbg-accent\b/);
  });

  it("não quebra o rótulo no meio (whitespace-nowrap)", async () => {
    await renderStory(S.SecaoEPagina, meta);
    expect(screen.getByLabelText(/^Fonte:/)).toHaveClass("whitespace-nowrap");
  });
});
