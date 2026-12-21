import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/chat/chat-bubble.stories";
import { renderStory } from "../../helpers/render-story";

describe("ChatBubble", () => {
  it("assistente: renderiza Markdown e citação, em balão card à esquerda", async () => {
    const { container } = await renderStory(S.Assistente, meta);
    const bubble = screen.getByRole("article", { name: "Resposta do EasyBoardGame" });
    expect(container.querySelector("strong")?.textContent).toBe("Sim.");
    expect(screen.getByLabelText("Fonte: 3. Turno, 3.1 Comprar, p. 3")).toBeInTheDocument();
    expect(bubble).toHaveClass("bg-card", "self-start");
  });

  it("usuário: texto literal (sem Markdown), em balão secondary à direita", async () => {
    const { container } = await renderStory(S.Usuario, meta);
    const bubble = screen.getByRole("article", { name: "Sua pergunta" });
    expect(bubble).toHaveTextContent("posso comprar duas cartas no mesmo **turno**?");
    expect(container.querySelector("strong")).toBeNull();
    expect(bubble).toHaveClass("bg-secondary", "self-end");
  });

  it("usuário preserva quebras de linha", async () => {
    await renderStory(S.Usuario, meta);
    expect(screen.getByRole("article")).toHaveClass("whitespace-pre-wrap");
  });

  it("pendente sem texto: indicador 'Consultando o manual…' anunciado (aria-live)", async () => {
    await renderStory(S.Pensando, meta);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Consultando o manual…");
  });

  it("pendente com texto chegando: mostra o texto, sem o indicador", async () => {
    await renderStory(S.Pensando, meta, { text: "Parcial **ok**" });
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByText("ok").tagName).toBe("STRONG");
  });

  it("balões limitam a largura para não ocupar a tela toda", async () => {
    await renderStory(S.Usuario, meta);
    expect(screen.getByRole("article").className).toMatch(/max-w-/);
  });
});

// V3 "Fichas de regra" (chosen 2026-12-10): inside the rule card, no bubble frame; the question is
// the card's title. The standalone bubble above stays as it was.
describe("ChatBubble · dentro da ficha (V3)", () => {
  it("pergunta na ficha: título em negrito, sem balão, quebras de linha preservadas", async () => {
    await renderStory(S.PerguntaNaFicha, meta);
    const q = screen.getByRole("article", { name: "Sua pergunta" });
    expect(q).toHaveClass("font-extrabold", "whitespace-pre-wrap");
    expect(q.className).not.toMatch(/\b(bg-secondary|self-end|max-w-)/);
  });

  it("resposta na ficha: Markdown e citação, sem balão", async () => {
    const { container } = await renderStory(S.RespostaNaFicha, meta);
    const a = screen.getByRole("article", { name: "Resposta do EasyBoardGame" });
    expect(container.querySelector("strong")?.textContent).toBe("Sim.");
    expect(screen.getByLabelText("Fonte: 3. Turno, 3.1 Comprar, p. 3")).toBeInTheDocument();
    expect(a.className).not.toMatch(/\b(bg-card|self-start|max-w-)/);
  });
});

// G5: the evals found a long lesson that stopped mid-sentence at the output cap, with no word about it.
describe("ChatBubble · resposta cortada pelo limite de tamanho", () => {
  const NOTE = "Esta resposta ficou longa demais e parou aqui. Para ver o resto, pergunte sobre uma parte específica.";

  it("cortada: o aviso vem depois do texto, e a avaliação continua", async () => {
    await renderStory(S.Cortada, meta);
    const note = screen.getByText(NOTE);
    const text = screen.getByText(/o jogador mais novo/);
    expect(text.compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("group", { name: "Avalie a resposta" })).toBeInTheDocument();
  });

  it("dentro da ficha também avisa", async () => {
    await renderStory(S.CortadaNaFicha, meta);
    expect(screen.getByText(NOTE)).toBeInTheDocument();
  });

  it("em inglês", async () => {
    await renderStory(S.CortadaEmIngles, meta);
    expect(screen.getByText("This answer got too long and stopped here. To see the rest, ask about a specific part.")).toBeInTheDocument();
  });

  it("resposta completa, resposta chegando e pergunta: sem aviso", async () => {
    const whole = await renderStory(S.Assistente, meta);
    expect(screen.queryByText(NOTE)).toBeNull();
    whole.unmount();
    const pending = await renderStory(S.Cortada, meta, { pending: true });
    expect(screen.queryByText(NOTE)).toBeNull();
    pending.unmount();
    await renderStory(S.Usuario, meta, { cut: true });
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
