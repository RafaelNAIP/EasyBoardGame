import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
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

// V3 "Aviso na mesa" (user's choice, 2026-12-10): empty states are a rule card with the spine;
// errors are a notice with the actions as text buttons.
describe("EmptyState · ficha (V3)", () => {
  it("é uma ficha de madeira com a lombada laranja, que é só enfeite (nada de borda tracejada)", async () => {
    const { container } = await renderStory(E.Default, emptyMeta);
    const card = container.querySelector("[data-empty-state]")!;
    expect(card).toHaveClass("bg-card", "shadow-piece", "relative");
    expect(card).not.toHaveClass("border-dashed");
    const spine = card.querySelector("[data-spine]");
    expect(spine).toHaveAttribute("aria-hidden", "true");
    expect(spine).toHaveClass("bg-primary");
    expect(screen.getByRole("heading", { name: "Nenhum jogo no catálogo ainda" })).toHaveClass("font-extrabold");
  });

  it("com ícone: aparece no topo, amarelo e só enfeite; sem ícone, nenhum", async () => {
    const { container } = await renderStory(E.ComIcone, emptyMeta);
    const icon = container.querySelector("[data-empty-state] > svg")!;
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveClass("text-accent");
    const { container: plain } = await renderStory(E.Default, emptyMeta);
    expect(plain.querySelector("[data-empty-state] > svg")).toBeNull();
  });
});

describe("ErrorState · aviso (V3)", () => {
  it("aviso com borda vermelha; 'Tentar de novo' é um botão com cara de link", async () => {
    await renderStory(R.ComTentarDeNovo, errorMeta);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveClass("rounded-2xl", "border-destructive/60");
    expect(within(alert).getByRole("button", { name: "Tentar de novo" })).toHaveClass("underline");
  });

  it("atalho extra: aparece antes de 'Tentar de novo', em laranja, e chama a ação", async () => {
    const onClick = vi.fn();
    await renderStory(R.ComAtalho, errorMeta, { action: { label: "Abrir chave e modelo", onClick } });
    const alert = screen.getByRole("alert");
    const buttons = within(alert).getAllByRole("button").map((b) => b.textContent);
    expect(buttons).toEqual(["Abrir chave e modelo", "Tentar de novo"]);
    const shortcut = within(alert).getByRole("button", { name: "Abrir chave e modelo" });
    expect(shortcut).toHaveClass("text-primary");
    await userEvent.click(shortcut);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("sem atalho, só 'Tentar de novo'", async () => {
    await renderStory(R.ComTentarDeNovo, errorMeta);
    expect(within(screen.getByRole("alert")).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Tentar de novo",
    ]);
  });
});
