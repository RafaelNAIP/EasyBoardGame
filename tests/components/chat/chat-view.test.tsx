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

// V3 "Fichas de regra" (chosen 2026-12-10): each question and its answer share one rule card. The
// two articles ("Sua pergunta", "Resposta do EasyBoardGame") stay, so screen readers and the E2E
// read the conversation as before.
const cards = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>("[data-rule-card]")];
const labels = (el: HTMLElement) => within(el).getAllByRole("article").map((a) => a.getAttribute("aria-label"));

describe("ChatView · fichas de regra (V3)", () => {
  it("pergunta e resposta na mesma ficha, a pergunta primeiro", async () => {
    const { container } = await renderStory(S.Conversa, meta);
    expect(cards(container)).toHaveLength(1);
    expect(labels(cards(container)[0]!)).toEqual(["Sua pergunta", "Resposta do EasyBoardGame"]);
  });

  it("duas perguntas: duas fichas, na ordem, cada uma com a sua resposta", async () => {
    const { container } = await renderStory(S.DuasPerguntas, meta);
    const [first, second] = cards(container);
    expect(cards(container)).toHaveLength(2);
    expect(first).toHaveTextContent("posso comprar duas cartas");
    expect(first).not.toHaveTextContent("Embaralhe");
    expect(second).toHaveTextContent("e se o baralho acabar?");
    expect(second).toHaveTextContent("Embaralhe o descarte");
    expect(labels(second!)).toEqual(["Sua pergunta", "Resposta do EasyBoardGame"]);
  });

  it("enviada e sem resposta: a própria ficha mostra 'Consultando o manual…'", async () => {
    const { container } = await renderStory(S.Consultando, meta);
    expect(cards(container)).toHaveLength(1);
    expect(within(cards(container)[0]!).getByRole("status")).toHaveTextContent("Consultando o manual…");
  });

  it("respondendo: o texto parcial fica na ficha da pergunta", async () => {
    const { container } = await renderStory(S.Respondendo, meta);
    expect(cards(container)).toHaveLength(1);
    expect(within(cards(container)[0]!).getByText("Sim.").tagName).toBe("STRONG");
  });

  it("resposta sem pergunta antes: uma ficha só com a resposta", async () => {
    const { container } = await renderStory(S.Conversa, meta, {
      messages: [{ id: "a0", role: "assistant", text: "Olá." }],
    });
    expect(cards(container)).toHaveLength(1);
    expect(labels(cards(container)[0]!)).toEqual(["Resposta do EasyBoardGame"]);
  });

  it("duas perguntas seguidas sem resposta (erro no meio): cada pergunta na sua ficha", async () => {
    const { container } = await renderStory(S.Conversa, meta, {
      messages: [
        { id: "u1", role: "user", text: "primeira" },
        { id: "u2", role: "user", text: "segunda" },
      ],
    });
    expect(cards(container).map((c) => c.textContent)).toEqual(["primeira", "segunda"]);
  });

  it("duas respostas seguidas: a segunda não apaga a primeira, vai para uma ficha própria", async () => {
    const { container } = await renderStory(S.Conversa, meta, {
      messages: [
        { id: "u1", role: "user", text: "pergunta" },
        { id: "a1", role: "assistant", text: "primeira resposta" },
        { id: "a2", role: "assistant", text: "segunda resposta" },
      ],
    });
    expect(cards(container).map((c) => c.textContent)).toEqual(["perguntaprimeira resposta", "segunda resposta"]);
  });

  it("nova pergunta esperando: 'Consultando o manual…' só na última ficha", async () => {
    const { container } = await renderStory(S.DuasPerguntas, meta, {
      messages: [
        { id: "u1", role: "user", text: "primeira" },
        { id: "a1", role: "assistant", text: "resposta" },
        { id: "u2", role: "user", text: "segunda" },
      ],
      status: "submitted",
    });
    const [first, second] = cards(container);
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(within(first!).queryByRole("status")).toBeNull();
    expect(within(second!).getByRole("status")).toHaveTextContent("Consultando o manual…");
  });

  it("a ficha é um card de madeira com a lombada laranja, que é só enfeite", async () => {
    const { container } = await renderStory(S.Conversa, meta);
    const card = cards(container)[0]!;
    expect(card).toHaveClass("bg-card", "text-card-foreground", "shadow-piece");
    const spine = card.querySelector("[data-spine]");
    expect(spine).toHaveAttribute("aria-hidden", "true");
    expect(spine).toHaveClass("bg-primary");
  });

  it("na ficha a pergunta é o título e a resposta não tem balão próprio", async () => {
    await renderStory(S.Conversa, meta);
    const q = screen.getByRole("article", { name: "Sua pergunta" });
    const a = screen.getByRole("article", { name: "Resposta do EasyBoardGame" });
    expect(q).toHaveClass("font-extrabold");
    expect(q).not.toHaveClass("bg-secondary");
    expect(a).not.toHaveClass("bg-card");
  });
});

describe("ChatView · cabeçalho com a capa (V3)", () => {
  it("com coverColors: a capa do jogo, esmaecida, atrás do nome", async () => {
    const { container } = await renderStory(S.ComCapa, meta);
    const cover = container.querySelector("header [data-cover]") as HTMLElement;
    expect(cover).not.toBeNull();
    expect(cover).toHaveAttribute("aria-hidden", "true");
    expect(cover.style.backgroundImage).toContain("linear-gradient");
    expect(cover.style.backgroundImage).toMatch(/#3f7d5a|rgb\(63, 125, 90\)/i);
    expect(container.querySelector("header [data-fade]")?.className).toMatch(/\bto-background\b/);
    expect(screen.getByRole("heading", { level: 1, name: "Jogo de Exemplo" })).toHaveClass("text-xl", "font-extrabold");
  });

  it("sem coverColors: capa com as cores do tema (nenhuma cor literal)", async () => {
    const { container } = await renderStory(S.Conversa, meta);
    const cover = container.querySelector("header [data-cover]") as HTMLElement;
    expect(cover).not.toBeNull();
    expect(cover.style.backgroundImage).toBe("");
    expect(cover.className).toMatch(/from-secondary/);
  });
});

describe("ChatView · vazio (V3)", () => {
  it("sugestões em lista, com o título 'Comece por aqui'", async () => {
    await renderStory(S.Vazio, meta);
    expect(screen.getByText("Comece por aqui")).toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Sugestões de pergunta" })).toHaveClass("flex-col");
  });

  it("em inglês: 'Start here'", async () => {
    await renderStory(S.VazioEmIngles, meta);
    expect(screen.getByText("Start here")).toBeInTheDocument();
  });
});

// V3 "Aviso na mesa": the question's card says "Sem resposta." and the notice sits above the field.
describe("ChatView · erro como aviso na mesa (V3)", () => {
  it("o aviso fica no rodapé, acima do campo, fora da conversa", async () => {
    await renderStory(S.Erro, meta);
    const alert = screen.getByRole("alert");
    expect(alert.closest("footer")).not.toBeNull();
    expect(screen.getByRole("log")).not.toContainElement(alert);
    // Above the field: the notice comes before the textbox in the footer.
    const field = screen.getByRole("textbox", { name: "Sua pergunta" });
    expect(alert.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("a ficha da pergunta diz 'Sem resposta.' e a lombada apaga", async () => {
    const { container } = await renderStory(S.Erro, meta);
    const [card] = cards(container);
    expect(within(card!).getByText("Sem resposta.")).toBeInTheDocument();
    const spine = card!.querySelector("[data-spine]");
    expect(spine).toHaveClass("bg-border");
    expect(spine).not.toHaveClass("bg-primary");
  });

  it("sem erro, nada de 'Sem resposta.' e a lombada continua laranja", async () => {
    const { container } = await renderStory(S.Conversa, meta, {
      messages: [{ id: "u1", role: "user", text: "pergunta" }],
    });
    expect(screen.queryByText("Sem resposta.")).toBeNull();
    expect(cards(container)[0]!.querySelector("[data-spine]")).toHaveClass("bg-primary");
  });

  it("com erro, só a última ficha diz 'Sem resposta.'; as respondidas ficam como estão", async () => {
    const { container } = await renderStory(S.Erro, meta, {
      messages: [
        { id: "u1", role: "user", text: "primeira" },
        { id: "a1", role: "assistant", text: "resposta" },
        { id: "u2", role: "user", text: "segunda" },
      ],
    });
    const [first, second] = cards(container);
    expect(within(first!).queryByText("Sem resposta.")).toBeNull();
    expect(first!.querySelector("[data-spine]")).toHaveClass("bg-primary");
    expect(within(second!).getByText("Sem resposta.")).toBeInTheDocument();
  });

  it("erro da chave: 'Abrir chave e modelo' abre o painel da chave", async () => {
    await renderStory(S.ErroDaChave, meta);
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("A Anthropic não aceitou essa chave.");
    const keyButton = screen.getByRole("button", { name: "Chave e modelo" });
    expect(keyButton).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Chave e modelo" })).toBeNull();
    await userEvent.click(within(alert).getByRole("button", { name: "Abrir chave e modelo" }));
    expect(keyButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Chave e modelo" })).toBeInTheDocument();
  });

  it("duas perguntas sem resposta e erro: só a última diz 'Sem resposta.'", async () => {
    const { container } = await renderStory(S.Erro, meta, {
      messages: [
        { id: "u1", role: "user", text: "primeira" },
        { id: "u2", role: "user", text: "segunda" },
      ],
    });
    expect(cards(container).map((c) => c.textContent)).toEqual(["primeira", "segundaSem resposta."]);
  });

  it("com o painel já aberto, 'Abrir chave e modelo' não o fecha", async () => {
    await renderStory(S.ErroDaChave, meta);
    const keyButton = screen.getByRole("button", { name: "Chave e modelo" });
    await userEvent.click(keyButton);
    await userEvent.click(within(screen.getByRole("alert")).getByRole("button", { name: "Abrir chave e modelo" }));
    expect(keyButton).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Chave e modelo" })).toBeInTheDocument();
  });

  it("erro que a chave não resolve (sobrecarga): sem o atalho", async () => {
    await renderStory(S.Erro, meta, { errorKind: "overloaded" });
    expect(within(screen.getByRole("alert")).queryByRole("button", { name: "Abrir chave e modelo" })).toBeNull();
  });

  it("em inglês: 'No answer.' e 'Open key and model'", async () => {
    await renderStory(S.ErroDaChaveEmIngles, meta);
    expect(screen.getByText("No answer.")).toBeInTheDocument();
    expect(within(screen.getByRole("alert")).getByRole("button", { name: "Open key and model" })).toBeInTheDocument();
  });
});

describe("ChatView · tema do jogo (V5)", () => {
  it("as cores do jogo viram variáveis CSS no container do chat", async () => {
    const { container } = await renderStory(S.ComTemaDoJogo, meta);
    const root = container.querySelector<HTMLElement>("[data-slot=chat-view]")!;
    expect(root.style.getPropertyValue("--background")).toBe("#0f2a1d");
    expect(root.style.getPropertyValue("--card")).toBe("#1a3d2b");
    expect(root.style.getPropertyValue("--muted")).toBe("#16382a");
    // Only what the game sets: the rest keeps the base theme.
    expect(root.style.getPropertyValue("--primary")).toBe("");
  });

  it("sem tema: o container não sobrescreve nada", async () => {
    const { container } = await renderStory(S.Conversa, meta);
    expect(container.querySelector("[data-slot=chat-view]")).not.toHaveAttribute("style");
  });
});
