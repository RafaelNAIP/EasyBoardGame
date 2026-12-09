import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ComponentType } from "react";
import userEvent from "@testing-library/user-event";
import { composeStory } from "@storybook/nextjs-vite";
import meta, * as S from "@/components/chat/chat-view.stories";
import { renderStory } from "../../helpers/render-story";

/** A composed story as these tests use it: a component with Storybook's async `load` and `args`. */
type ComposedStory = ComponentType<Record<string, unknown>> & { load(): Promise<void>; args: Record<string, unknown> };

describe("ChatView · estrutura de tela cheia", () => {
  it("cabeçalho com voltar ao catálogo, nome do jogo e versão do manual", async () => {
    await renderStory(S.Vazio, meta);
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "Voltar ao catálogo" })).toHaveAttribute("href", "/pt-BR");
    expect(within(header).getByRole("heading", { level: 1, name: "Jogo de Exemplo" })).toBeInTheDocument();
    expect(header).toHaveTextContent("1ª edição (fictício)");
  });

  it("ocupa a altura da tela (dvh), com mensagens rolando e campo fixo embaixo", async () => {
    const { container } = await renderStory(S.Conversa, meta);
    const root = container.querySelector("[data-slot=chat-view]");
    expect(root).toHaveClass("h-dvh", "flex", "flex-col");
    const log = screen.getByRole("log", { name: "Conversa" });
    expect(log).toHaveClass("flex-1", "overflow-y-auto");
    // the field comes after the message area, outside it
    expect(log.contains(screen.getByRole("textbox", { name: "Sua pergunta" }))).toBe(false);
  });

  it("respeita a área segura do iPhone no rodapé", async () => {
    const { container } = await renderStory(S.Vazio, meta);
    expect(container.querySelector("footer")?.className).toMatch(/safe-area-inset-bottom/);
  });
});

describe("ChatView · auto-scroll", () => {
  /** jsdom does no layout: pins the message area's measurements (content 3000px, viewport 600px). */
  async function setup() {
    const Composed = composeStory(S.Conversa, meta) as unknown as ComposedStory;
    await Composed.load();
    const view = render(<Composed />);
    const log = screen.getByRole("log", { name: "Conversa" });
    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 3000 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 600 });
    const messages = Composed.args.messages as { id: string; role: string; text: string }[];
    const newText = () =>
      view.rerender(<Composed messages={[...messages, { id: "novo", role: "assistant", text: "Mais texto" }]} />);
    return { log, newText };
  }

  it("usuário no fim: texto novo leva a tela até o fim", async () => {
    const { log, newText } = await setup();
    log.scrollTop = 2400; // no fim (3000 - 600)
    fireEvent.scroll(log);
    newText();
    expect(log.scrollTop).toBe(3000);
  });

  it("usuário subiu para reler: texto novo não mexe na rolagem", async () => {
    const { log, newText } = await setup();
    log.scrollTop = 1000;
    fireEvent.scroll(log);
    newText();
    expect(log.scrollTop).toBe(1000);
  });

  it("voltou ao fim depois de reler: a tela volta a acompanhar", async () => {
    const { log, newText } = await setup();
    log.scrollTop = 1000;
    fireEvent.scroll(log);
    log.scrollTop = 2400;
    fireEvent.scroll(log);
    newText();
    expect(log.scrollTop).toBe(3000);
  });
});

describe("ChatView · chat vazio", () => {
  it("boas-vindas + sugestões; tocar numa sugestão chama onPick com o texto", async () => {
    const onPick = vi.fn();
    await renderStory(S.Vazio, meta, { onPick });
    expect(screen.getByRole("group", { name: "Sugestões de pergunta" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Me ensina a jogar do zero" }));
    expect(onPick).toHaveBeenCalledExactlyOnceWith("Me ensina a jogar do zero");
  });

  it("com mensagens, as sugestões somem", async () => {
    await renderStory(S.Conversa, meta);
    expect(within(screen.getByRole("log")).getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByRole("group", { name: "Sugestões de pergunta" })).toBeNull();
  });
});

describe("ChatView · conversa", () => {
  it("balões na ordem, com Markdown na resposta", async () => {
    const { container } = await renderStory(S.Conversa, meta);
    const log = screen.getByRole("log");
    expect(within(log).getAllByRole("article").map((a) => a.getAttribute("aria-label"))).toEqual([
      "Sua pergunta",
      "Resposta do EasyBoardGame",
    ]);
    expect(container.querySelector("strong")?.textContent).toBe("Sim.");
    expect(screen.getByLabelText("Fonte: 3. Turno, 3.1 Comprar, p. 3")).toBeInTheDocument();
  });

  it("enviado e sem resposta ainda: balão 'Consultando o manual…'", async () => {
    await renderStory(S.Consultando, meta);
    expect(screen.getByRole("status")).toHaveTextContent("Consultando o manual…");
    expect(screen.getAllByRole("article")).toHaveLength(2);
  });

  it("respondendo: texto parcial aparece e o botão vira Parar", async () => {
    const onStop = vi.fn();
    await renderStory(S.Respondendo, meta, { onStop });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getAllByRole("article")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Parar" }));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it("pronto: campo envia com onSubmit", async () => {
    const onSubmit = vi.fn();
    await renderStory(S.Conversa, meta, { onSubmit, input: "e o desempate?" });
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("ChatView · erro", () => {
  it("mostra a mensagem amigável e 'Tentar de novo' chama onRetry", async () => {
    const onRetry = vi.fn();
    await renderStory(S.Erro, meta, { onRetry });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("O serviço de IA está sobrecarregado agora.");
    await userEvent.click(within(alert).getByRole("button", { name: "Tentar de novo" }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("com erro, o campo continua disponível para outra pergunta", async () => {
    await renderStory(S.Erro, meta);
    expect(screen.getByRole("textbox", { name: "Sua pergunta" })).toBeEnabled();
  });

  it("sem erro, não há alerta", async () => {
    await renderStory(S.Conversa, meta);
    expect(screen.getByRole("log")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

// F10 · bring your own key: with no free trial, the chat asks for the key up front
// and keeps "Chave e modelo" one tap away in the header.
describe("ChatView · chave e modelo", () => {
  it("sem chave e sem conversa: pede a chave na tela vazia, e as sugestões continuam", async () => {
    await renderStory(S.SemChave, meta);
    const log = screen.getByRole("log", { name: "Conversa" });
    expect(within(log).getByLabelText("Sua chave da Anthropic")).toBeInTheDocument();
    expect(within(log).getByRole("button", { name: "Como se vence?" })).toBeInTheDocument();
  });

  it("com chave salva: a tela vazia não pede a chave", async () => {
    await renderStory(S.Vazio, meta);
    expect(screen.getByRole("button", { name: "Como se vence?" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Chave e modelo" })).toBeNull();
  });

  it("botão 'Chave e modelo' no cabeçalho abre e fecha o painel", async () => {
    await renderStory(S.Conversa, meta);
    const button = within(screen.getByRole("banner")).getByRole("button", { name: "Chave e modelo" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Chave e modelo" })).toBeNull();

    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("region", { name: "Chave e modelo" });
    expect(within(panel).getByRole("button", { name: "Esquecer chave" })).toBeInTheDocument();

    await userEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Chave e modelo" })).toBeNull();
  });

  it("sem chave e com o painel aberto: um painel só, não dois", async () => {
    await renderStory(S.SemChave, meta);
    await userEvent.click(screen.getByRole("button", { name: "Chave e modelo" }));
    expect(screen.getAllByRole("region", { name: "Chave e modelo" })).toHaveLength(1);
  });

  it("o painel repassa as ações (salvar chave, trocar modelo)", async () => {
    const onSaveKey = vi.fn();
    const onModelChange = vi.fn();
    await renderStory(S.SemChave, meta, {
      keySettings: { ...S.SemChave.args!.keySettings!, onSaveKey, onModelChange },
    });
    await userEvent.type(screen.getByLabelText("Sua chave da Anthropic"), "sk-ant-x{Enter}");
    expect(onSaveKey).toHaveBeenCalledWith("sk-ant-x");
    await userEvent.click(screen.getByRole("radio", { name: "Opus 5.5" }));
    expect(onModelChange).toHaveBeenCalledWith("claude-opus-5-5");
  });
});

describe("ChatView · conversa vazia abre no topo", () => {
  it("sem mensagens, não rola até o fim (o painel da chave e as boas-vindas ficam à vista)", async () => {
    const Composed = composeStory(S.SemChave, meta) as unknown as ComposedStory;
    await Composed.load();
    const view = render(<Composed />);
    const log = screen.getByRole("log", { name: "Conversa" });
    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 1200 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 600 });
    view.rerender(<Composed messages={[]} />);
    expect(log.scrollTop).toBe(0);
  });

  it("com mensagens, continua descendo até o fim", async () => {
    const Composed = composeStory(S.Conversa, meta) as unknown as ComposedStory;
    await Composed.load();
    const view = render(<Composed />);
    const log = screen.getByRole("log", { name: "Conversa" });
    Object.defineProperty(log, "scrollHeight", { configurable: true, value: 1200 });
    Object.defineProperty(log, "clientHeight", { configurable: true, value: 600 });
    view.rerender(<Composed messages={[...(Composed.args.messages as unknown[])]} />);
    expect(log.scrollTop).toBe(1200);
  });
});

describe("ChatView · em inglês", () => {
  it("cabeçalho, conversa e campo em inglês", async () => {
    await renderStory(S.VazioEmIngles, meta);
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "Back to catalog" })).toHaveAttribute("href", "/en");
    expect(within(header).getByRole("button", { name: "Key and model" })).toBeInTheDocument();
    expect(header).toHaveTextContent("Rulebook: 1ª edição (fictício)");
    expect(screen.getByRole("log", { name: "Conversation" })).toBeInTheDocument();
    const field = screen.getByRole("textbox", { name: "Your question" });
    expect(field).toHaveAttribute("placeholder", "Ask about a rule…");
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("boas-vindas com o nome do jogo e sugestões em inglês (o bot responde no idioma da pergunta)", async () => {
    const onPick = vi.fn();
    await renderStory(S.VazioEmIngles, meta, { onPick });
    expect(screen.getByRole("heading", { level: 2, name: "Ask about any rule of Jogo de Exemplo" })).toBeInTheDocument();
    const chips = within(screen.getByRole("group", { name: "Question suggestions" })).getAllByRole("button");
    expect(chips.map((c) => c.textContent)).toEqual([
      "Teach me to play from scratch",
      "How does a turn work?",
      "How do you win?",
    ]);
    await userEvent.click(chips[1]!);
    expect(onPick).toHaveBeenCalledWith("How does a turn work?");
  });

  it("enquanto consulta: 'Checking the manual…' e o botão 'Stop'", async () => {
    await renderStory(S.ConsultandoEmIngles, meta);
    expect(screen.getByRole("status")).toHaveTextContent("Checking the manual…");
    expect(screen.getByRole("button", { name: "Stop" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Your question" })).toBeInTheDocument();
  });

  it("citações com o rótulo 'Source' para leitores de tela", async () => {
    await renderStory(S.ConversaEmIngles, meta);
    expect(screen.getByRole("article", { name: "EasyBoardGame's answer" })).toBeInTheDocument();
    expect(screen.getAllByRole("note")[0]).toHaveAccessibleName("Source: 3. Turno, 3.1 Comprar, p. 3");
  });
});

// F11: the game page credits the publisher and says under which license the manual is used.
describe("ChatView · crédito da editora e licença do manual", () => {
  const credit = () => screen.getByRole("contentinfo");

  it("licença livre: editora e licença", async () => {
    await renderStory(S.CreditoLicencaLivre, meta);
    expect(credit()).toHaveTextContent("Manual de Editora Fictícia, sob a licença CC-BY-4.0.");
  });

  it("com autorização da editora", async () => {
    await renderStory(S.CreditoComAutorizacao, meta);
    expect(credit()).toHaveTextContent("Manual de Editora Fictícia, usado com autorização.");
  });

  it("sem licença (uso local): os direitos são da editora", async () => {
    await renderStory(S.CreditoSemLicenca, meta);
    expect(credit()).toHaveTextContent("Manual de Mythic Games / Ubisoft. Todos os direitos são da editora.");
  });

  it("em inglês", async () => {
    await renderStory(S.CreditoEmIngles, meta);
    expect(credit()).toHaveTextContent("Rulebook by Mythic Games / Ubisoft. All rights belong to the publisher.");
  });

  it("continua visível com a conversa em andamento", async () => {
    await renderStory(S.CreditoConversa, meta);
    expect(credit()).toHaveTextContent("Manual de Editora Fictícia, sob a licença CC0-1.0.");
  });

  it("sem editora no meta.json: sem linha de crédito", async () => {
    await renderStory(S.Vazio, meta);
    expect(credit()).not.toHaveTextContent(/Manual de|Rulebook by/);
  });

  it("editora sem licença declarada: só o nome", async () => {
    await renderStory(S.Vazio, meta, {
      game: { name: "Jogo de Exemplo", manualVersion: "1", publisher: "Editora Fictícia" },
    });
    expect(credit()).toHaveTextContent("Manual de Editora Fictícia.");
    expect(credit()).not.toHaveTextContent(/licença|autorização|direitos/);
  });
});
