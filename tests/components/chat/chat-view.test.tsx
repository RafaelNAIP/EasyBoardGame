import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { composeStory } from "@storybook/nextjs-vite";
import meta, * as S from "@/components/chat/chat-view.stories";
import { renderStory } from "../../helpers/render-story";

describe("ChatView · estrutura de tela cheia", () => {
  it("cabeçalho com voltar ao catálogo, nome do jogo e versão do manual", async () => {
    await renderStory(S.Vazio, meta);
    const header = screen.getByRole("banner");
    expect(within(header).getByRole("link", { name: "Voltar ao catálogo" })).toHaveAttribute("href", "/");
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
    const Composed = composeStory(S.Conversa, meta) as any;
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
