import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/chat/chat-view.stories";
import { renderStory } from "../../helpers/render-story";

const invitation = "Tente perguntar com outras palavras ou usar o nome que aparece no manual.";
const refusal = S.Recusa.args!.messages!;

describe("ChatView · convite após recusa (E5)", () => {
  it("mostra o convite na conversa após a recusa sem enviar uma pergunta", async () => {
    const onSubmit = vi.fn();
    const onPick = vi.fn();
    const onInputChange = vi.fn();
    await renderStory(S.Recusa, meta, { onSubmit, onPick, onInputChange });
    const log = screen.getByRole("log");
    const hint = within(log).getByText(invitation);
    const answer = within(log).getByText("Não encontrei isso no manual.");
    expect(answer.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toEqual(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(onPick).not.toHaveBeenCalled();
    expect(onInputChange).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: "Sua pergunta" })).toHaveValue("");
  });

  it("reconhece a recusa em inglês e traduz o convite no idioma do site", async () => {
    await renderStory(S.RecusaEmIngles, meta);
    expect(screen.getByText("Try asking in other words or using the name in the rulebook.")).toBeInTheDocument();
  });

  it("reconhece a recusa formatada pelo Markdown", async () => {
    await renderStory(S.Recusa, meta, {
      messages: [refusal[0], { ...refusal[1], text: "  **NÃO ENCONTREI ISSO NO MANUAL.**" }],
    });
    expect(screen.getByText(invitation)).toBeInTheDocument();
  });

  it.each(["submitted", "streaming", "error"])("não mostra durante status %s", async (status) => {
    await renderStory(S.Recusa, meta, { status });
    expect(screen.queryByText(invitation)).toBeNull();
  });

  it("não mostra após corte no limite de saída", async () => {
    await renderStory(S.Recusa, meta, { messages: [refusal[0], { ...refusal[1], cut: true }] });
    expect(screen.queryByText(invitation)).toBeNull();
  });

  it("não mostra após uma resposta interrompida", async () => {
    await renderStory(S.Recusa, meta, { messages: [refusal[0], { ...refusal[1], interrupted: true }] });
    expect(screen.queryByText(invitation)).toBeNull();
  });

  it("não mostra quando a última resposta apenas aponta uma lacuna", async () => {
    await renderStory(S.Recusa, meta, {
      messages: [refusal[0], { ...refusal[1], text: "Você recebe uma carta. Não encontrei isso no manual sobre pontos." }],
    });
    expect(screen.queryByText(invitation)).toBeNull();
  });

  it("não mostra quando a última mensagem é uma nova pergunta", async () => {
    await renderStory(S.Recusa, meta, {
      messages: [...refusal, { id: "u2", role: "user", text: "E no próximo turno?" }],
    });
    expect(screen.queryByText(invitation)).toBeNull();
  });

  it("mostra uma única vez com duas recusas na conversa", async () => {
    await renderStory(S.Recusa, meta, {
      messages: [...refusal, { ...refusal[0], id: "u2" }, { ...refusal[1], id: "a2" }],
    });
    expect(screen.getAllByText(invitation)).toHaveLength(1);
  });
});
