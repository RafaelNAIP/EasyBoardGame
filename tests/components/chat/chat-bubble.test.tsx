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
