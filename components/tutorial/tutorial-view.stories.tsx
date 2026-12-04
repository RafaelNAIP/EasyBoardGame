import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TutorialView } from "./tutorial-view";

const meta = {
  title: "Tutorial/TutorialView",
  component: TutorialView,
  parameters: { layout: "fullscreen" },
  args: {
    // On the page, the prompt comes from docs/PROMPT-CLEAN-MD.md (read at build time).
    prompt: [
      "Você vai transformar o manual de regras de um board game em dois arquivos para o EasyBoardGame…",
      "",
      "## Etapa 1 · Levantamento (PARE)",
      "",
      "Leia o manual inteiro antes de escrever qualquer coisa.",
      "",
      "```json",
      '{ "id": "nome-do-jogo" }',
      "```",
    ].join("\n"),
  },
} satisfies Meta<typeof TutorialView>;
export default meta;

export const Padrao: StoryObj<typeof meta> = {};

/** English version (/en/tutorial): on the page, the prompt comes from docs/PROMPT-CLEAN-MD.en.md. */
export const EmIngles: StoryObj<typeof meta> = {
  parameters: { locale: "en" },
  args: { prompt: "You are going to turn a board game rulebook into files for EasyBoardGame…" },
};
