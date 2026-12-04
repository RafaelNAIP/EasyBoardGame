import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/chat/chat-input.stories";
import { renderStory } from "../../helpers/render-story";
import { MAX_QUESTION_CHARS } from "@/lib/core/limits";

describe("ChatInput", () => {
  it("campo acessível como 'Sua pergunta' com o placeholder", async () => {
    await renderStory(S.Vazio, meta);
    expect(screen.getByRole("textbox", { name: "Sua pergunta" })).toHaveAttribute(
      "placeholder",
      "Pergunte uma regra…",
    );
  });

  it("digitar chama onChange com o texto", async () => {
    const onChange = vi.fn();
    await renderStory(S.Vazio, meta, { onChange });
    await userEvent.type(screen.getByRole("textbox"), "a");
    expect(onChange).toHaveBeenCalledWith("a");
  });

  it("vazio ou só espaços: Enviar desabilitado e Enter não envia", async () => {
    const onSubmit = vi.fn();
    await renderStory(S.Vazio, meta, { value: "   ", onSubmit });
    expect(screen.getByRole("button", { name: "Enviar" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox"), "{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("com texto: clicar em Enviar envia", async () => {
    const onSubmit = vi.fn();
    await renderStory(S.ComTexto, meta, { onSubmit });
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("Enter envia; Shift+Enter não (quebra de linha)", async () => {
    const onSubmit = vi.fn();
    await renderStory(S.ComTexto, meta, { onSubmit });
    const box = screen.getByRole("textbox");
    await userEvent.type(box, "{Shift>}{Enter}{/Shift}");
    expect(onSubmit).not.toHaveBeenCalled();
    await userEvent.type(box, "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("respondendo: botão vira 'Parar' e chama onStop; Enter não envia de novo", async () => {
    const onStop = vi.fn();
    const onSubmit = vi.fn();
    await renderStory(S.Respondendo, meta, { onStop, onSubmit, value: "outra pergunta" });
    expect(screen.queryByRole("button", { name: "Enviar" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Parar" }));
    expect(onStop).toHaveBeenCalledTimes(1);
    await userEvent.type(screen.getByRole("textbox"), "{Enter}");
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("campo aceita no máximo 2000 caracteres, o mesmo limite do servidor", async () => {
    await renderStory(S.Vazio, meta);
    expect(screen.getByRole("textbox")).toHaveAttribute("maxlength", String(MAX_QUESTION_CHARS));
    expect(MAX_QUESTION_CHARS).toBe(2000);
  });

  it("fonte de 16px no campo (evita zoom automático no iPhone)", async () => {
    await renderStory(S.Vazio, meta);
    expect(screen.getByRole("textbox")).toHaveClass("text-base");
  });
});
