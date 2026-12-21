import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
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

/** Phase M: 👍/👎 under a finished answer. */
export const ComAvaliacao: Story = { args: { feedback: null, onFeedback: fn() } };
export const AvaliadaUtil: Story = { args: { feedback: "up", onFeedback: fn() } };
export const ComAvaliacaoEmIngles: Story = { ...ComAvaliacao, parameters: { locale: "en" } };

// V3 "Fichas de regra": inside the rule card the bubble drops its own frame.
export const PerguntaNaFicha: Story = { args: { ...Usuario.args, inCard: true } };
export const RespostaNaFicha: Story = { args: { inCard: true } };

/** The answer hit the output cap: the text stops mid-sentence and the note says so. */
export const Cortada: Story = {
  args: { text: "**Preparação.** Cada jogador compra 5 cartas (Fonte: 2. Preparação, p. 2).\n\nDepois, o jogador mais novo", cut: true, onFeedback: fn() },
};
export const CortadaEmIngles: Story = { ...Cortada, parameters: { locale: "en" } };
export const CortadaNaFicha: Story = { args: { ...Cortada.args, inCard: true } };
