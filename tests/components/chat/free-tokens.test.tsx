import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/chat/free-tokens.stories";
import { renderStory } from "../../helpers/render-story";

// Phase G3 "Fichas na mesa": the round tokens are decoration; the information is the text.

const tokens = (c: HTMLElement) => Array.from(c.querySelectorAll("[data-token]")).map((t) => t.getAttribute("data-token"));

describe("FreeTokens", () => {
  it("cinco fichas cheias e o texto no plural", async () => {
    const { container } = await renderStory(S.Cinco, meta);
    expect(tokens(container)).toEqual(["full", "full", "full", "full", "full"]);
    expect(screen.getByText("5 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("3 de 5: três cheias à esquerda, duas vazias", async () => {
    const { container } = await renderStory(S.Tres, meta);
    expect(tokens(container)).toEqual(["full", "full", "full", "empty", "empty"]);
    expect(screen.getByText("3 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("1 de 5: singular correto", async () => {
    const { container } = await renderStory(S.Uma, meta);
    expect(tokens(container)).toEqual(["full", "empty", "empty", "empty", "empty"]);
    expect(screen.getByText("1 pergunta grátis hoje")).toBeInTheDocument();
  });

  it("0: todas vazias e o texto diz 'Nenhuma'", async () => {
    const { container } = await renderStory(S.Zero, meta);
    expect(tokens(container)).toEqual(["empty", "empty", "empty", "empty", "empty"]);
    expect(screen.getByText("Nenhuma pergunta grátis hoje")).toBeInTheDocument();
  });

  it("convite (limite 15): uma ficha só e o número ao lado", async () => {
    const { container } = await renderStory(S.Convite, meta);
    expect(tokens(container)).toEqual(["full"]);
    expect(screen.getByText("12 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("convite sem saldo: a ficha única fica vazia", async () => {
    const { container } = await renderStory(S.Convite, meta, { left: 0 });
    expect(tokens(container)).toEqual(["empty"]);
  });

  it("as fichas são decorativas para o leitor de tela; o texto é a informação, anunciada com educação", async () => {
    const { container } = await renderStory(S.Tres, meta);
    expect(container.querySelector("[data-token]")!.closest("[aria-hidden=true]")).not.toBeNull();
    const text = screen.getByText("3 perguntas grátis hoje");
    expect(text.closest("[aria-hidden=true]")).toBeNull();
    expect(text.closest("[role=status]")).not.toBeNull();
  });

  it("só tokens semânticos: cheia em primary, vazia só com contorno border; transição some com movimento reduzido", async () => {
    const { container } = await renderStory(S.Tres, meta);
    const [full, , , empty] = Array.from(container.querySelectorAll("[data-token]"));
    expect(full).toHaveClass("bg-primary", "motion-reduce:transition-none");
    expect(empty).toHaveClass("border-border");
    expect(empty).not.toHaveClass("bg-primary");
    expect(container.innerHTML).not.toMatch(/#[0-9a-f]{3,6}|rgb\(|(?:bg|border|text)-(?:red|green|blue|amber|gray|slate|zinc)-/i);
  });

  it("em inglês", async () => {
    await renderStory(S.UmaEmIngles, meta);
    expect(screen.getByText("1 free question today")).toBeInTheDocument();
  });

  it("em inglês, plural", async () => {
    await renderStory(S.CincoEmIngles, meta);
    expect(screen.getByText("5 free questions today")).toBeInTheDocument();
  });
});
