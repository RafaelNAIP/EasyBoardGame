import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import meta, * as S from "@/components/feedback/page-loading.stories";
import { DiceMark } from "@/components/brand/dice-mark";
import { renderStory } from "../../helpers/render-story";

// V4 (user's choice, 2026-12-10): the site's dice hopping in place with a short line while a page
// loads; still for whoever asks the system for reduced motion.
describe("PageLoading", () => {
  it.each([
    [S.Catalogo, "Arrumando a mesa…"],
    [S.Jogo, "Abrindo o manual…"],
    [S.CatalogoEmIngles, "Setting up the table…"],
    [S.JogoEmIngles, "Opening the rulebook…"],
  ])("anuncia o que está carregando (%#)", async (story, text) => {
    await renderStory(story, meta);
    expect(screen.getByRole("status")).toHaveTextContent(text);
  });

  it("o dado pula no lugar, é só enfeite e para com movimento reduzido", async () => {
    await renderStory(S.Catalogo, meta);
    const dice = screen.getByRole("status").querySelector("svg")!;
    expect(dice).toHaveAttribute("aria-hidden", "true");
    expect(dice).toHaveClass("animate-bounce", "motion-reduce:animate-none", "text-primary");
  });
});

describe("DiceMark", () => {
  it("o dado do site: só enfeite, com a cor pedida no traço", () => {
    const { container } = render(<DiceMark size={32} color="#f2a541" />);
    const svg = container.querySelector("svg")!;
    expect(svg).toHaveAttribute("aria-hidden", "true");
    expect(svg).toHaveAttribute("width", "32");
    expect(svg).toHaveAttribute("stroke", "#f2a541");
    // The box and the four pips of the lucide "Dices" icon.
    expect(svg.querySelectorAll("rect")).toHaveLength(1);
    expect(svg.querySelectorAll("path")).toHaveLength(5);
  });

  it("sem cor: segue a cor do texto", () => {
    const { container } = render(<DiceMark />);
    expect(container.querySelector("svg")).toHaveAttribute("stroke", "currentColor");
  });
});
