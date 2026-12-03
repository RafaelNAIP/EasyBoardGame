import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TutorialStep } from "./tutorial-step";

const meta = {
  title: "Tutorial/TutorialStep",
  component: TutorialStep,
  // O passo é um <li>: a story o põe dentro de uma lista numerada, como na página.
  decorators: [
    (Story) => (
      <ol className="max-w-2xl p-4">
        <Story />
      </ol>
    ),
  ],
  args: {
    number: 1,
    title: "Escolha o jogo",
    children: <p>Só entram manuais com licença livre ou autorização por escrito da editora.</p>,
    check: "o manual tem licença ou autorização.",
  },
} satisfies Meta<typeof TutorialStep>;
export default meta;

export const Padrao: StoryObj<typeof meta> = {};

export const SemConferencia: StoryObj<typeof meta> = { args: { check: undefined } };
