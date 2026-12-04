import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/settings/key-settings.stories";
import { renderStory } from "../../helpers/render-story";

// F10 · bring your own key: where the user pastes their Anthropic key and picks the model.
// The key stays only in this browser; the screen never shows it whole.

const SAVED = "sk-ant-api03-exemplo-fict1cio-0000-wxyz";

describe("KeySettings · sem chave salva", () => {
  it("campo de senha 'Sua chave da Anthropic', sem autocompletar nem corretor", async () => {
    await renderStory(S.SemChave, meta);
    const field = screen.getByLabelText("Sua chave da Anthropic");
    expect(field).toHaveAttribute("type", "password");
    expect(field).toHaveAttribute("autocomplete", "off");
    expect(field).toHaveAttribute("spellcheck", "false");
  });

  it("'Salvar chave' fica desabilitado com o campo vazio ou só com espaços", async () => {
    const onSaveKey = vi.fn();
    await renderStory(S.SemChave, meta, { onSaveKey });
    const save = screen.getByRole("button", { name: "Salvar chave" });
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Sua chave da Anthropic"), "   ");
    expect(save).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Sua chave da Anthropic"), "{Enter}");
    expect(onSaveKey).not.toHaveBeenCalled();
  });

  it("salvar manda a chave sem espaços nas pontas e limpa o campo", async () => {
    const onSaveKey = vi.fn();
    await renderStory(S.SemChave, meta, { onSaveKey });
    const field = screen.getByLabelText("Sua chave da Anthropic");
    await userEvent.type(field, "  sk-ant-minha-chave  ");
    await userEvent.click(screen.getByRole("button", { name: "Salvar chave" }));
    expect(onSaveKey).toHaveBeenCalledTimes(1);
    expect(onSaveKey).toHaveBeenCalledWith("sk-ant-minha-chave");
    expect(field).toHaveValue("");
  });

  it("Enter no campo também salva", async () => {
    const onSaveKey = vi.fn();
    await renderStory(S.SemChave, meta, { onSaveKey });
    await userEvent.type(screen.getByLabelText("Sua chave da Anthropic"), "sk-ant-x{Enter}");
    expect(onSaveKey).toHaveBeenCalledWith("sk-ant-x");
  });

  it("link para criar a chave no Console da Anthropic, em nova aba", async () => {
    await renderStory(S.SemChave, meta);
    const link = screen.getByRole("link", { name: /criar uma chave/i });
    expect(link).toHaveAttribute("href", "https://console.anthropic.com/settings/keys");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("avisa onde a chave fica e quem paga", async () => {
    await renderStory(S.SemChave, meta);
    expect(screen.getByText(/fica salva só neste navegador/i)).toBeInTheDocument();
    expect(screen.getByText(/não guarda/i)).toBeInTheDocument();
    expect(screen.getByText(/sua conta da Anthropic/i)).toBeInTheDocument();
  });

  it("mostra o campo, e não 'Esquecer chave'", async () => {
    await renderStory(S.SemChave, meta);
    expect(screen.getByLabelText("Sua chave da Anthropic")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Esquecer chave" })).toBeNull();
  });
});

describe("KeySettings · com chave salva", () => {
  it("mostra só a chave mascarada, nunca inteira", async () => {
    const { container } = await renderStory(S.ComChave, meta);
    expect(screen.getByText("sk-ant-…wxyz")).toBeInTheDocument();
    expect(container.innerHTML).not.toContain(SAVED);
    expect(container.innerHTML).not.toContain("fict1cio");
  });

  it("mostra 'Esquecer chave', e não o campo da chave", async () => {
    await renderStory(S.ComChave, meta);
    expect(screen.getByRole("button", { name: "Esquecer chave" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Sua chave da Anthropic")).toBeNull();
  });

  it("'Esquecer chave' chama onForgetKey", async () => {
    const onForgetKey = vi.fn();
    await renderStory(S.ComChave, meta, { onForgetKey });
    await userEvent.click(screen.getByRole("button", { name: "Esquecer chave" }));
    expect(onForgetKey).toHaveBeenCalledTimes(1);
  });
});

describe("KeySettings · modelo", () => {
  it("Haiku, Sonnet, Opus e Outro, com o custo de cada um", async () => {
    await renderStory(S.SemChave, meta);
    const group = screen.getByRole("radiogroup", { name: "Modelo" });
    expect(within(group).getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual([
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-opus-5-5",
      "outro",
    ]);
    expect(screen.getByRole("radio", { name: "Haiku 5.5" })).toHaveAccessibleDescription(
      "~US$ 0,001 por pergunta",
    );
    expect(screen.getByRole("radio", { name: "Opus 5.5" })).toHaveAccessibleDescription(
      "~US$ 0,02 por pergunta",
    );
  });

  it("marca o modelo atual", async () => {
    await renderStory(S.ComChave, meta);
    expect(screen.getByRole("radio", { name: "Sonnet 5.5" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Haiku 5.5" })).not.toBeChecked();
  });

  it("escolher outro modelo da lista chama onModelChange com o id", async () => {
    const onModelChange = vi.fn();
    await renderStory(S.SemChave, meta, { onModelChange });
    await userEvent.click(screen.getByRole("radio", { name: "Opus 5.5" }));
    expect(onModelChange).toHaveBeenCalledWith("claude-opus-5-5");
  });

  it("modelo fora da lista: 'Outro' marcado e o nome no campo", async () => {
    await renderStory(S.ModeloPersonalizado, meta);
    expect(screen.getByRole("radio", { name: "Outro" })).toBeChecked();
    expect(screen.getByLabelText("Nome do modelo")).toHaveValue("claude-opus-4-8");
  });

  it("'Outro': campo aparece só quando marcado; 'Usar' manda o nome digitado", async () => {
    const onModelChange = vi.fn();
    await renderStory(S.SemChave, meta, { onModelChange });
    expect(screen.queryByLabelText("Nome do modelo")).toBeNull();
    await userEvent.click(screen.getByRole("radio", { name: "Outro" }));
    expect(onModelChange).not.toHaveBeenCalled();
    await userEvent.type(screen.getByLabelText("Nome do modelo"), " claude-opus-4-8 ");
    await userEvent.click(screen.getByRole("button", { name: "Usar" }));
    expect(onModelChange).toHaveBeenCalledWith("claude-opus-4-8");
  });

  it("marcar 'Outro' desmarca o modelo atual da lista", async () => {
    await renderStory(S.ComChave, meta);
    await userEvent.click(screen.getByRole("radio", { name: "Outro" }));
    expect(screen.getByRole("radio", { name: "Outro" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Sonnet 5.5" })).not.toBeChecked();
  });

  it("'Outro' com nome fora do formato Claude: 'Usar' desabilitado", async () => {
    await renderStory(S.SemChave, meta);
    await userEvent.click(screen.getByRole("radio", { name: "Outro" }));
    await userEvent.type(screen.getByLabelText("Nome do modelo"), "gpt-5");
    expect(screen.getByRole("button", { name: "Usar" })).toBeDisabled();
  });
});

describe("KeySettings · em inglês", () => {
  it("rótulos e botões em inglês", async () => {
    await renderStory(S.SemChaveEmIngles, meta);
    expect(screen.getByRole("heading", { name: "Key and model" })).toBeInTheDocument();
    expect(screen.getByLabelText("Your Anthropic key")).toHaveAttribute("type", "password");
    expect(screen.getByRole("button", { name: "Save key" })).toBeDisabled();
    expect(screen.getByRole("link", { name: /create a key/i })).toHaveAttribute(
      "href",
      "https://console.anthropic.com/settings/keys",
    );
    expect(screen.getByRole("radio", { name: "Other" })).toBeInTheDocument();
  });

  it("custo com ponto decimal e 'per question'", async () => {
    await renderStory(S.SemChaveEmIngles, meta);
    const group = screen.getByRole("radiogroup", { name: "Model" });
    expect(within(group).getByRole("radio", { name: "Haiku 5.5" })).toHaveAccessibleDescription(
      "~US$ 0.001 per question",
    );
    expect(within(group).getByRole("radio", { name: "Sonnet 5.5" })).toHaveAccessibleDescription(
      "~US$ 0.01 per question",
    );
    expect(within(group).getByRole("radio", { name: "Opus 5.5" })).toHaveAccessibleDescription(
      "~US$ 0.02 per question",
    );
  });
});
