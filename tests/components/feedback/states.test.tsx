import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import emptyMeta, * as E from "@/components/feedback/empty-state.stories";
import errorMeta, * as R from "@/components/feedback/error-state.stories";
import { renderStory } from "../../helpers/render-story";

describe("EmptyState", () => {
  it("mostra título e descrição", async () => {
    await renderStory(E.Default, emptyMeta);
    expect(screen.getByRole("heading", { name: "Nenhum jogo no catálogo ainda" })).toBeInTheDocument();
    expect(screen.getByText("Adicione um manual em manuais/ para começar.")).toBeInTheDocument();
  });

  it("sem descrição não renderiza parágrafo vazio", async () => {
    const { container } = await renderStory(E.SemDescricao, emptyMeta);
    expect(screen.getByRole("heading", { name: "Nenhum jogo no catálogo ainda" })).toBeInTheDocument();
    expect(container.querySelectorAll("p")).toHaveLength(0);
  });

  it("renderiza a ação passada", async () => {
    await renderStory(E.ComAcao, emptyMeta);
    expect(screen.getByRole("link", { name: "Voltar ao catálogo" })).toBeInTheDocument();
  });
});

describe("ErrorState", () => {
  it("é anunciado ao leitor de tela (role=alert) com título e descrição", async () => {
    await renderStory(R.ComTentarDeNovo, errorMeta);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Não consegui responder agora");
    expect(alert).toHaveTextContent("O serviço de IA está sobrecarregado agora.");
  });

  it("'Tentar de novo' chama onRetry", async () => {
    const onRetry = vi.fn();
    await renderStory(R.ComTentarDeNovo, errorMeta, { onRetry });
    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("sem onRetry não mostra o botão", async () => {
    await renderStory(R.SemTentarDeNovo, errorMeta);
    expect(screen.getByRole("alert")).toHaveTextContent("Não consegui responder agora");
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("ErrorState · em inglês", () => {
  it("botão 'Try again' chama onRetry", async () => {
    const onRetry = vi.fn();
    await renderStory(R.EmIngles, errorMeta, { onRetry });
    expect(screen.getByRole("alert")).toHaveTextContent("I couldn't answer");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
