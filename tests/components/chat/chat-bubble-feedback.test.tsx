import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/chat/chat-bubble.stories";
import { renderStory } from "../../helpers/render-story";

// Phase M: 👍/👎 under each finished answer (answer_feedback event).
describe("ChatBubble · avaliação da resposta (Fase M)", () => {
  it("resposta pronta com onFeedback: grupo 'Avalie a resposta' com dois botões, nenhum marcado", async () => {
    await renderStory(S.ComAvaliacao, meta);
    const group = screen.getByRole("group", { name: "Avalie a resposta" });
    const up = within(group).getByRole("button", { name: "Resposta útil" });
    const down = within(group).getByRole("button", { name: "Resposta não ajudou" });
    expect(up).toHaveAttribute("aria-pressed", "false");
    expect(down).toHaveAttribute("aria-pressed", "false");
  });

  it("clicar em 👍 chama onFeedback('up'); em 👎, onFeedback('down')", async () => {
    const onFeedback = vi.fn();
    await renderStory(S.ComAvaliacao, meta, { onFeedback });
    await userEvent.click(screen.getByRole("button", { name: "Resposta útil" }));
    await userEvent.click(screen.getByRole("button", { name: "Resposta não ajudou" }));
    expect(onFeedback.mock.calls).toEqual([["up"], ["down"]]);
  });

  it("já avaliada: o botão escolhido fica marcado e clicar nele de novo não manda outro evento", async () => {
    const onFeedback = vi.fn();
    await renderStory(S.AvaliadaUtil, meta, { onFeedback });
    const up = screen.getByRole("button", { name: "Resposta útil" });
    expect(up).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Resposta não ajudou" })).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(up);
    expect(onFeedback).not.toHaveBeenCalled();
  });

  // Each "doesn't show" case first checks the same story DOES show it, so it can't pass by accident.
  it("sem onFeedback ou na pergunta do usuário não mostra os botões", async () => {
    const without = await renderStory(S.ComAvaliacao, meta, { onFeedback: undefined });
    expect(screen.getByRole("article", { name: "Resposta do EasyBoardGame" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Avalie a resposta" })).toBeNull();
    without.unmount();
    const withFeedback = await renderStory(S.ComAvaliacao, meta);
    expect(screen.getByRole("group", { name: "Avalie a resposta" })).toBeInTheDocument();
    withFeedback.unmount();
    await renderStory(S.ComAvaliacao, meta, { role: "user", text: "pergunta" });
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("resposta ainda chegando (pending) não mostra os botões; pronta, mostra", async () => {
    const pending = await renderStory(S.ComAvaliacao, meta, { pending: true, text: "Parcial" });
    expect(screen.queryByRole("group", { name: "Avalie a resposta" })).toBeNull();
    pending.unmount();
    await renderStory(S.ComAvaliacao, meta, { pending: false, text: "Pronta" });
    expect(screen.getByRole("group", { name: "Avalie a resposta" })).toBeInTheDocument();
  });

  it("em inglês", async () => {
    await renderStory(S.ComAvaliacaoEmIngles, meta);
    const group = screen.getByRole("group", { name: "Rate this answer" });
    expect(within(group).getByRole("button", { name: "Helpful answer" })).toBeInTheDocument();
    expect(within(group).getByRole("button", { name: "Not helpful" })).toBeInTheDocument();
  });

  it("alvos de toque de pelo menos 44 px (size-11)", async () => {
    await renderStory(S.ComAvaliacao, meta);
    for (const b of screen.getAllByRole("button")) expect(b).toHaveClass("size-11");
  });
});
