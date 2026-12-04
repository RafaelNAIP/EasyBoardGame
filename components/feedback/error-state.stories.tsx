import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { ErrorState } from "./error-state";

const meta = {
  title: "Feedback/ErrorState",
  component: ErrorState,
  args: {
    title: "Não consegui responder agora", // screen title; the description is the friendly message
    description: "O serviço de IA está sobrecarregado agora. Tente de novo em instantes.",
    onRetry: fn(),
  },
} satisfies Meta<typeof ErrorState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ComTentarDeNovo: Story = {};
export const SemTentarDeNovo: Story = { args: { onRetry: undefined } };

/** English version: the retry button in English (title and description come from the caller). */
export const EmIngles: Story = {
  parameters: { locale: "en" },
  args: { title: "I couldn't answer", description: "The AI service is overloaded right now. Try again in a moment." },
};
