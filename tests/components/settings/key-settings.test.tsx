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

// Phase P: the provider comes from the model name. Picking a provider switches to its default
// model; the key field, the link to create a key and the model list follow the provider.
describe("KeySettings · provedor (Fase P)", () => {
  it("Anthropic, Google e OpenAI; marca o provedor do modelo atual", async () => {
    await renderStory(S.SemChave, meta);
    const group = screen.getByRole("radiogroup", { name: "Provedor" });
    expect(within(group).getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual([
      "anthropic",
      "google",
      "openai",
    ]);
    expect(within(group).getByRole("radio", { name: "Anthropic (Claude)" })).toBeChecked();
    expect(within(group).getByRole("radio", { name: "Google (Gemini)" })).not.toBeChecked();
    expect(within(group).getByRole("radio", { name: "OpenAI (GPT)" })).not.toBeChecked();
  });

  it("escolher um provedor troca para o modelo padrão dele", async () => {
    const onModelChange = vi.fn();
    await renderStory(S.SemChave, meta, { onModelChange });
    await userEvent.click(screen.getByRole("radio", { name: "Google (Gemini)" }));
    expect(onModelChange).toHaveBeenLastCalledWith("gemini-3.5-flash-lite");
    await userEvent.click(screen.getByRole("radio", { name: "OpenAI (GPT)" }));
    expect(onModelChange).toHaveBeenLastCalledWith("gpt-6-luna");
    expect(onModelChange).toHaveBeenCalledTimes(2);
  });

  it("clicar no provedor já marcado não troca o modelo", async () => {
    const onModelChange = vi.fn();
    await renderStory(S.ComChave, meta, { onModelChange });
    await userEvent.click(screen.getByRole("radio", { name: "Anthropic (Claude)" }));
    expect(onModelChange).not.toHaveBeenCalled();
  });

  it("Gemini: lista do Gemini com custo, e o modelo atual marcado", async () => {
    await renderStory(S.ComGemini, meta);
    expect(screen.getByRole("radio", { name: "Google (Gemini)" })).toBeChecked();
    const group = screen.getByRole("radiogroup", { name: "Modelo" });
    expect(within(group).getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual([
      "gemini-3.5-flash-lite",
      "gemini-3.8-flash",
      "gemini-4-hydrogen",
      "gemini-3.1-pro-preview",
      "outro",
    ]);
    expect(screen.getByRole("radio", { name: "Gemini 3.8 Flash" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Gemini 3.5 Flash-Lite" })).toHaveAccessibleDescription(
      "~US$ 0,003 por pergunta",
    );
  });

  it("Gemini: campo, explicação e link falam do Google", async () => {
    await renderStory(S.ComGemini, meta);
    expect(screen.getByLabelText("Sua chave do Google")).toHaveAttribute("placeholder", "AIza…");
    expect(screen.queryByLabelText("Sua chave da Anthropic")).toBeNull();
    expect(screen.getByText(/repassa ao Google/i)).toBeInTheDocument();
    expect(screen.getByText(/sua conta do Google/i)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Criar uma chave no Google AI Studio" });
    expect(link).toHaveAttribute("href", "https://aistudio.google.com/apikey");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("Gemini: avisa que no plano grátis o Google usa o conteúdo", async () => {
    await renderStory(S.ComGemini, meta);
    expect(screen.getByText(/plano gratuito/i)).toHaveTextContent(
      /Google pode usar suas perguntas e respostas para melhorar os produtos dele/,
    );
  });

  it("o aviso do plano grátis só aparece com o Gemini", async () => {
    await renderStory(S.SemChave, meta);
    expect(screen.queryByText(/plano gratuito/i)).toBeNull();
    await renderStory(S.ComOpenAI, meta);
    expect(screen.queryByText(/plano gratuito/i)).toBeNull();
  });

  it("OpenAI: lista, custo, campo e link da OpenAI", async () => {
    await renderStory(S.ComOpenAI, meta);
    expect(screen.getByRole("radio", { name: "OpenAI (GPT)" })).toBeChecked();
    const group = screen.getByRole("radiogroup", { name: "Modelo" });
    expect(within(group).getAllByRole("radio").map((r) => r.getAttribute("value"))).toEqual([
      "gpt-6-luna",
      "gpt-6.1-terra",
      "outro",
    ]);
    expect(screen.getByRole("radio", { name: "GPT-6.1 Terra" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "GPT-6 Luna" })).toHaveAccessibleDescription(
      "~US$ 0,0008 por pergunta",
    );
    expect(screen.getByLabelText("Sua chave da OpenAI")).toHaveAttribute("placeholder", "sk-…");
    expect(screen.getByText(/sua conta da OpenAI/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Criar uma chave no painel da OpenAI" })).toHaveAttribute(
      "href",
      "https://platform.openai.com/settings/organization/api-keys",
    );
  });

  it("Anthropic continua como antes (placeholder e textos)", async () => {
    await renderStory(S.SemChave, meta);
    expect(screen.getByLabelText("Sua chave da Anthropic")).toHaveAttribute("placeholder", "sk-ant-…");
    expect(screen.getByText(/repassa à Anthropic/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Criar uma chave no Console da Anthropic" })).toBeInTheDocument();
  });

  it("'Outro' com o Gemini: só aceita nome do Gemini", async () => {
    const onModelChange = vi.fn();
    await renderStory(S.ComGemini, meta, { onModelChange });
    await userEvent.click(screen.getByRole("radio", { name: "Outro" }));
    const field = screen.getByLabelText("Nome do modelo");
    expect(field).toHaveAttribute("placeholder", "gemini-…");
    await userEvent.type(field, "claude-opus-4-8");
    expect(screen.getByRole("button", { name: "Usar" })).toBeDisabled();
    await userEvent.clear(field);
    await userEvent.type(field, "gemini-2.5-pro");
    await userEvent.click(screen.getByRole("button", { name: "Usar" }));
    expect(onModelChange).toHaveBeenCalledWith("gemini-2.5-pro");
  });

  it("'Outro' com a OpenAI: placeholder gpt-… e recusa nome do Gemini", async () => {
    await renderStory(S.ComOpenAI, meta);
    await userEvent.click(screen.getByRole("radio", { name: "Outro" }));
    const field = screen.getByLabelText("Nome do modelo");
    expect(field).toHaveAttribute("placeholder", "gpt-…");
    await userEvent.type(field, "gemini-2.5-pro");
    expect(screen.getByRole("button", { name: "Usar" })).toBeDisabled();
  });

  it("modelo do Gemini fora da lista: Google marcado, 'Outro' marcado e o nome no campo", async () => {
    await renderStory(S.GeminiPersonalizado, meta);
    expect(screen.getByRole("radio", { name: "Google (Gemini)" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Outro" })).toBeChecked();
    expect(screen.getByLabelText("Nome do modelo")).toHaveValue("gemini-2.5-pro");
  });

  it("trocar de provedor limpa a chave digitada e não salvada", async () => {
    const onSaveKey = vi.fn();
    await renderStory(S.SemChave, meta, { onSaveKey });
    const field = screen.getByLabelText("Sua chave da Anthropic");
    await userEvent.type(field, "sk-ant-meio-digitada");
    await userEvent.click(screen.getByRole("radio", { name: "Google (Gemini)" }));
    expect(field).toHaveValue("");
    expect(onSaveKey).not.toHaveBeenCalled();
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

  it("provedor em inglês; Gemini com campo, link e aviso em inglês", async () => {
    await renderStory(S.ComGeminiEmIngles, meta);
    const group = screen.getByRole("radiogroup", { name: "Provider" });
    expect(within(group).getByRole("radio", { name: "Google (Gemini)" })).toBeChecked();
    expect(screen.getByLabelText("Your Google key")).toHaveAttribute("type", "password");
    expect(screen.getByText(/passes it on to Google/i)).toBeInTheDocument();
    expect(screen.getByText(/your Google account/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create a key in Google AI Studio" })).toHaveAttribute(
      "href",
      "https://aistudio.google.com/apikey",
    );
    expect(screen.getByText(/free tier/i)).toHaveTextContent(
      /Google may use your questions and answers to improve its products/,
    );
    expect(screen.getByRole("radio", { name: "Gemini 3.5 Flash-Lite" })).toHaveAccessibleDescription(
      "~US$ 0.003 per question",
    );
  });

  it("OpenAI em inglês", async () => {
    await renderStory(S.ComOpenAIEmIngles, meta);
    expect(screen.getByLabelText("Your OpenAI key")).toBeInTheDocument();
    expect(screen.getByText(/your OpenAI account/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Create a key in the OpenAI dashboard" })).toBeInTheDocument();
    expect(screen.queryByText(/free tier/i)).toBeNull();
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

// V3 "Ficha compacta" (user's choice, 2026-12-10): one card with the rule cards' spine, the
// provider as a segmented bar, the explanation always visible with a lock, models as a price table.
describe("KeySettings · ficha compacta (V3)", () => {
  const section = () => screen.getByRole("region", { name: "Chave e modelo" });

  it("é uma ficha de madeira com a lombada laranja, que é só enfeite", async () => {
    await renderStory(S.SemChave, meta);
    expect(section()).toHaveClass("bg-card", "shadow-piece", "relative");
    expect(section()).not.toHaveClass("border");
    const spine = section().querySelector("[data-spine]");
    expect(spine).toHaveAttribute("aria-hidden", "true");
    expect(spine).toHaveClass("bg-primary");
  });

  it("o título é forte, como o das fichas de regra", async () => {
    await renderStory(S.SemChave, meta);
    expect(within(section()).getByRole("heading", { level: 2, name: "Chave e modelo" })).toHaveClass(
      "font-extrabold",
    );
  });

  it("provedor numa barra: o segmento mostra só o produto, o rádio guarda o nome inteiro", async () => {
    await renderStory(S.SemChave, meta);
    const group = screen.getByRole("radiogroup", { name: "Provedor" });
    const segments = [...group.querySelectorAll("label")];
    expect(segments.map((l) => l.textContent)).toEqual(["Claude", "Gemini", "GPT"]);
    // The real radio is transparent and covers the whole segment: the tap lands on it.
    for (const radio of within(group).getAllByRole("radio")) {
      expect(radio).toHaveClass("absolute", "inset-0", "opacity-0");
      expect(radio.parentElement).toHaveClass("relative");
    }
    // The checked segment is filled and the keyboard focus shows on the segment.
    for (const label of segments) {
      expect(label).toHaveClass("has-[:checked]:bg-primary", "has-[:focus-visible]:ring-[3px]");
    }
    expect(group).toHaveClass("grid-cols-3", "bg-muted");
  });

  it("barra em inglês também mostra só o produto", async () => {
    await renderStory(S.SemChaveEmIngles, meta);
    const group = screen.getByRole("radiogroup", { name: "Provider" });
    expect([...group.querySelectorAll("label")].map((l) => l.textContent)).toEqual(["Claude", "Gemini", "GPT"]);
    expect(within(group).getByRole("radio", { name: "Anthropic (Claude)" })).toBeChecked();
  });

  it("a explicação fica à vista com um cadeado que é só enfeite", async () => {
    await renderStory(S.SemChave, meta);
    const text = screen.getByText(/A chave fica salva só neste navegador/);
    const p = text.closest("p")!;
    expect(p.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(within(p).getByRole("link", { name: /criar uma chave/i })).toHaveClass("text-primary");
  });

  it("chave salva: um selo com a chave mascarada e 'Esquecer chave' ao lado", async () => {
    await renderStory(S.ComChave, meta);
    const key = screen.getByText("sk-ant-…wxyz");
    expect(key).toHaveClass("font-mono");
    const row = key.closest("[data-saved-key]")!;
    expect(row).not.toBeNull();
    expect(row.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(within(row as HTMLElement).getByRole("button", { name: "Esquecer chave" })).toBeInTheDocument();
  });

  it("modelos como tabela de preços: o custo alinhado à direita, em algarismos iguais", async () => {
    await renderStory(S.ComChave, meta);
    const radio = screen.getByRole("radio", { name: "Sonnet 5.5" });
    const cost = document.getElementById(radio.getAttribute("aria-describedby")!)!;
    expect(cost).toHaveClass("tabular-nums", "text-accent");
    expect(cost.parentElement).toHaveClass("justify-between");
  });

  it("nenhuma cor literal na ficha", async () => {
    await renderStory(S.ComChave, meta);
    expect(section().outerHTML).not.toMatch(/(text|bg|border)-(white|black|gray|zinc|neutral|slate|orange|amber)/);
  });
});
