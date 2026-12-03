import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { TutorialStep } from "./tutorial-step";

const meta = {
  title: "Tutorial/TutorialStep",
  component: TutorialStep,
  // The step is an <li>: the story puts it inside a numbered list, as on the page.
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
