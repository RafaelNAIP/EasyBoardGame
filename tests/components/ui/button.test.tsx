import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/ui/button.stories";
import { renderStory } from "../../helpers/render-story";

describe("Button", () => {
  it("renderiza um <button> com o texto e chama onClick", async () => {
    const onClick = vi.fn();
    await renderStory(S.Default, meta, { onClick });
    const btn = screen.getByRole("button", { name: "Enviar" });
    expect(btn.tagName).toBe("BUTTON");
    await userEvent.click(btn);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("type padrão é 'button' (não envia formulário sem querer)", async () => {
    await renderStory(S.Default, meta);
    expect(screen.getByRole("button")).toHaveAttribute("type", "button");
  });

  it("variante padrão usa o token primary; secundária usa secondary", async () => {
    const { unmount } = await renderStory(S.Default, meta);
    expect(screen.getByRole("button")).toHaveClass("bg-primary", "text-primary-foreground");
    unmount();
    await renderStory(S.Secondary, meta);
    expect(screen.getByRole("button")).toHaveClass("bg-secondary", "text-secondary-foreground");
  });

  it("tem anel de foco visível com o token ring", async () => {
    await renderStory(S.Default, meta);
    expect(screen.getByRole("button").className).toMatch(/focus-visible:ring/);
  });

  it("desabilitado não dispara onClick", async () => {
    const onClick = vi.fn();
    await renderStory(S.Disabled, meta, { onClick });
    const btn = screen.getByRole("button");
    expect(btn).toBeDisabled();
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("asChild aplica o estilo no filho (link) em vez de criar <button>", async () => {
    await renderStory(S.AsLink, meta);
    const link = screen.getByRole("link", { name: "Voltar ao catálogo" });
    expect(link).toHaveAttribute("href", "/");
    expect(link).toHaveClass("bg-primary");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("não usa cor literal nem nome da paleta (só tokens)", async () => {
    for (const story of [S.Default, S.Secondary, S.Outline, S.Ghost]) {
      const { unmount } = await renderStory(story, meta);
      expect(screen.getByRole("button").className).not.toMatch(/#[0-9a-f]{3,6}|emerald|fern|spruce|vanilla|shadow-grey/i);
      unmount();
    }
  });
});
