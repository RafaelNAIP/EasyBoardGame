import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/catalog/invite-notice.stories";
import { renderStory } from "../../helpers/render-story";

// Phase G4: a failed /convite link lands on the catalog with a short notice that does not say why.

describe("InviteNotice", () => {
  it("avisa em poucas palavras e anuncia com educação", async () => {
    await renderStory(S.Padrao, meta);
    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("Este convite não está valendo");
    expect(notice).toHaveTextContent("Peça um link novo");
  });

  it("não diz o motivo exato: nada de 'venceu', 'desligado' ou 'não existe' como fato", async () => {
    await renderStory(S.Padrao, meta);
    const text = screen.getByRole("status").textContent!;
    expect(text).not.toMatch(/\b(venceu|foi desligado|não existe|inexistente|expirou)\b/i);
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    expect(screen.getByRole("status")).toHaveTextContent("This invite is not working");
  });

  it("só tokens semânticos", async () => {
    const { container } = await renderStory(S.Padrao, meta);
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|rgb\(|(?:bg|border|text)-(?:red|green|blue|amber|gray|slate|zinc)-/i);
  });
});
