import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/tutorial/tutorial-step.stories";
import { renderStory } from "../../helpers/render-story";

describe("TutorialStep", () => {
  it("é um item de lista com o título como heading de nível 2", async () => {
    await renderStory(S.Padrao, meta);
    const item = screen.getByRole("listitem");
    expect(within(item).getByRole("heading", { level: 2 })).toHaveTextContent("Escolha o jogo");
  });

  it("mostra o número do passo", async () => {
    await renderStory(S.Padrao, meta, { number: 3 });
    expect(within(screen.getByRole("listitem")).getByText("3")).toBeInTheDocument();
  });

  it("o conteúdo fica dentro do passo", async () => {
    await renderStory(S.Padrao, meta);
    expect(within(screen.getByRole("listitem")).getByText(/licença livre/)).toBeInTheDocument();
  });

  it("mostra 'Deu certo se:' com a conferência, dentro do passo", async () => {
    await renderStory(S.Padrao, meta);
    const check = within(screen.getByRole("listitem")).getByText("Deu certo se:");
    expect(check.parentElement).toHaveTextContent("Deu certo se: o manual tem licença ou autorização.");
  });

  it("sem conferência → sem 'Deu certo se:'", async () => {
    await renderStory(S.SemConferencia, meta);
    expect(screen.getByRole("heading", { level: 2, name: "Escolha o jogo" })).toBeInTheDocument();
    expect(screen.queryByText("Deu certo se:")).toBeNull();
  });
});
