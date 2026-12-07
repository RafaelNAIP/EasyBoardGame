import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/chat/chat-view.stories";
import { renderStory } from "../../helpers/render-story";

// Phase M: the conversation shows 👍/👎 only on finished answers and says which message was rated.
describe("ChatView · avaliação das respostas (Fase M)", () => {
  it("cada resposta pronta tem a avaliação; a pergunta não", async () => {
    await renderStory(S.ConversaComAvaliacao, meta);
    expect(screen.getAllByRole("group", { name: "Avalie a resposta" })).toHaveLength(1);
    const answer = screen.getByRole("article", { name: "Resposta do EasyBoardGame" });
    expect(within(answer).getByRole("button", { name: "Resposta útil" })).toHaveAttribute("aria-pressed", "true");
  });

  it("clicar avisa o id da mensagem e o valor", async () => {
    const onFeedback = vi.fn();
    await renderStory(S.ConversaComAvaliacao, meta, { onFeedback });
    await userEvent.click(screen.getByRole("button", { name: "Resposta não ajudou" }));
    expect(onFeedback).toHaveBeenCalledWith("a1", "down");
  });

  it("a resposta que ainda está chegando não tem avaliação; terminada, tem", async () => {
    const streaming = await renderStory(S.RespondendoComAvaliacao, meta);
    expect(screen.getByRole("article", { name: "Resposta do EasyBoardGame" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Avalie a resposta" })).toBeNull();
    streaming.unmount();
    await renderStory(S.RespondendoComAvaliacao, meta, { status: "ready" });
    expect(screen.getByRole("group", { name: "Avalie a resposta" })).toBeInTheDocument();
  });

  it("sem onFeedback (como antes da Fase M) não mostra avaliação", async () => {
    const without = await renderStory(S.ConversaComAvaliacao, meta, { onFeedback: undefined });
    expect(screen.getByRole("article", { name: "Resposta do EasyBoardGame" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Avalie a resposta" })).toBeNull();
    without.unmount();
    // Control: the same story with onFeedback does show it.
    await renderStory(S.ConversaComAvaliacao, meta);
    expect(screen.getByRole("group", { name: "Avalie a resposta" })).toBeInTheDocument();
  });
});
