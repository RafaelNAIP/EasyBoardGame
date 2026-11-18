import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ErrorState } from "./error-state";

const meta = {
  title: "Feedback/ErrorState",
  component: ErrorState,
  args: {
    title: "Não consegui responder agora", // título da tela; a descrição é a mensagem amigável
    description: "O serviço de IA está sobrecarregado agora. Tente de novo em instantes.",
    onRetry: fn(),
  },
} satisfies Meta<typeof ErrorState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ComTentarDeNovo: Story = {};
export const SemTentarDeNovo: Story = { args: { onRetry: undefined } };
