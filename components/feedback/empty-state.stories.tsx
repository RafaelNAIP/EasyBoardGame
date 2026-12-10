import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Dices } from "lucide-react";
import { EmptyState } from "./empty-state";

const meta = {
  title: "Feedback/EmptyState",
  component: EmptyState,
  args: { title: "Nenhum jogo no catálogo ainda", description: "Adicione um manual em manuais/ para começar." },
} satisfies Meta<typeof EmptyState>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SemDescricao: Story = { args: { description: undefined } };
export const ComAcao: Story = { args: { action: <a href="/">Voltar ao catálogo</a> } };

/** V3 "Aviso na mesa": the icon at the top of the card. */
export const ComIcone: Story = { args: { icon: Dices } };
