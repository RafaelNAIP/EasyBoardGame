import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Markdown } from "./markdown";

const meta = {
  title: "Chat/Markdown",
  component: Markdown,
  decorators: [(Story) => <div className="max-w-xl rounded-2xl bg-card p-4 text-card-foreground"><Story /></div>],
} satisfies Meta<typeof Markdown>;
export default meta;
type Story = StoryObj<typeof meta>;

/** A resposta real que apareceu sem formatação antes da F6. */
export const RespostaReal: Story = {
  args: {
    text:
      "**Sim.** A ação **Comprar** consiste justamente em comprar 2 cartas do baralho (Fonte: 3. Turno, 3.1 Comprar, p. 3).\n\n" +
      "**Restrições:**\n" +
      "- Você faz **exatamente uma ação** por turno, então não dá para usar Comprar duas vezes (Fonte: 3. Turno, p. 3).\n" +
      "- Se escolher Comprar, **não pode jogar uma carta** no mesmo turno (Fonte: 3. Turno, p. 3).",
  },
};

export const Formatacao: Story = {
  args: {
    text:
      "Texto com **negrito**, *itálico*, ***os dois*** e `código`.\n\n" +
      "1. Primeiro passo\n2. Segundo passo\n\n" +
      "| Ação | Efeito |\n|---|---|\n| Comprar | 2 cartas |\n| Descansar | 2 [moeda] |\n\n" +
      "> Dica: o desempate é por [moeda] (Fonte: 4. Fim de jogo, p. 4).",
  },
};

export const NaoEncontrado: Story = { args: { text: "Não encontrei isso no manual." } };
