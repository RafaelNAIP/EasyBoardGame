import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/chat/suggestion-chips.stories";
import { renderStory } from "../../helpers/render-story";

describe("SuggestionChips", () => {
  it("um botão por sugestão, na ordem", async () => {
    await renderStory(S.Padrao, meta);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Me ensina a jogar do zero",
      "Como funciona um turno?",
      "Como se vence?",
    ]);
  });

  it("clicar envia o texto da sugestão clicada", async () => {
    const onPick = vi.fn();
    await renderStory(S.Padrao, meta, { onPick });
    await userEvent.click(screen.getByRole("button", { name: "Como se vence?" }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("Como se vence?");
  });

  it("agrupadas com rótulo acessível", async () => {
    await renderStory(S.Padrao, meta);
    expect(screen.getByRole("group", { name: "Sugestões de pergunta" })).toBeInTheDocument();
  });

  it("alvos de toque confortáveis no celular (altura mínima 44px)", async () => {
    await renderStory(S.Padrao, meta);
    for (const b of screen.getAllByRole("button")) expect(b).toHaveClass("min-h-11");
  });
});

describe("SuggestionChips · em lista (V3)", () => {
  it("uma sugestão por linha, largura toda, mesmo alvo de toque e mesmo envio", async () => {
    const onPick = vi.fn();
    await renderStory(S.EmLista, meta, { onPick });
    expect(screen.getByRole("group", { name: "Sugestões de pergunta" })).toHaveClass("flex-col");
    for (const b of screen.getAllByRole("button")) expect(b).toHaveClass("min-h-11", "w-full");
    await userEvent.click(screen.getByRole("button", { name: "Como se vence?" }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("Como se vence?");
  });

  it("sem layout: continuam os botões redondos lado a lado", async () => {
    await renderStory(S.Padrao, meta);
    expect(screen.getByRole("group", { name: "Sugestões de pergunta" })).toHaveClass("flex-wrap");
    expect(screen.getByRole("group", { name: "Sugestões de pergunta" })).not.toHaveClass("flex-col");
  });
});
