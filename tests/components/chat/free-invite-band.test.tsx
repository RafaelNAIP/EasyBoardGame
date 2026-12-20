import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/chat/free-invite-band.stories";
import { renderStory } from "../../helpers/render-story";

// Phase G4: "Acesso oferecido por Loja X", a quiet line with the free tokens.

describe("FreeInviteBand", () => {
  it("diz quem ofereceu o acesso", async () => {
    await renderStory(S.NomeCurto, meta);
    expect(screen.getByText("Acesso oferecido por Ludoteca Dado Certo")).toBeInTheDocument();
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    expect(screen.getByText("Access offered by Ludoteca Dado Certo")).toBeInTheDocument();
  });

  it("nome longo e nome sem espaços quebram dentro da tela de 375 px, em até duas linhas", async () => {
    for (const story of [S.NomeLongo, S.NomeSemEspacos]) {
      const { container, unmount } = await renderStory(story, meta);
      const line = container.querySelector("p")!;
      expect(line).toHaveClass("min-w-0", "line-clamp-2", "[overflow-wrap:anywhere]");
      unmount();
    }
  });

  it("o nome entra como texto (nada de HTML interpretado)", async () => {
    const { container } = await renderStory(S.NomeCurto, meta, { name: "<img src=x onerror=alert(1)> & Cia" });
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("Acesso oferecido por <img src=x onerror=alert(1)> & Cia")).toBeInTheDocument();
  });

  it("só tokens semânticos, sem cor literal", async () => {
    const { container } = await renderStory(S.NomeCurto, meta);
    expect(container.querySelector("p")).toHaveClass("text-muted-foreground");
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|rgb\(|(?:bg|border|text)-(?:red|green|blue|amber|gray|slate|zinc)-/i);
  });
});
