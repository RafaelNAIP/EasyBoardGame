import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ChatBubble } from "./chat-bubble";

const meta = {
  title: "Chat/ChatBubble",
  component: ChatBubble,
  decorators: [(Story) => <div className="flex max-w-2xl flex-col"><Story /></div>],
  args: { role: "assistant", text: "**Sim.** Compre 2 cartas (Fonte: 3. Turno, 3.1 Comprar, p. 3)." },
} satisfies Meta<typeof ChatBubble>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Assistente: Story = {};
export const Usuario: Story = { args: { role: "user", text: "posso comprar duas cartas no mesmo **turno**?" } };
export const Pensando: Story = { args: { text: "", pending: true } };
