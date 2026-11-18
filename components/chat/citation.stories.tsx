import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Citation } from "./citation";

const meta = {
  title: "Chat/Citation",
  component: Citation,
  args: { source: "3. Turno, 3.1 Comprar, p. 3", label: "§3.1 · p. 3" },
} satisfies Meta<typeof Citation>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SecaoEPagina: Story = {};
export const SemNumero: Story = { args: { source: "Glossário de símbolos", label: "Glossário de símbolos" } };
