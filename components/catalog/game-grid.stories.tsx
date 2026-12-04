import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { GameMeta } from "@/lib/core/types";
import { GameGrid } from "./game-grid";

const game = (id: string, name: string): GameMeta => ({
  id,
  name,
  manualVersion: "1ª ed.",
  language: "pt-BR",
  description: `Manual de ${name}.`,
  minPlayers: 2,
  maxPlayers: 4,
});

const meta = {
  title: "Catálogo/GameGrid",
  component: GameGrid,
  args: { games: [game("azul", "Azul"), game("catan", "Catan"), game("exemplo", "Jogo de Exemplo")] },
} satisfies Meta<typeof GameGrid>;
export default meta;
type Story = StoryObj<typeof meta>;

export const TresJogos: Story = {};
export const Vazio: Story = { args: { games: [] } };

/** English version, empty catalog. */
export const VazioEmIngles: Story = { args: { games: [] }, parameters: { locale: "en" } };
export const EmIngles: Story = { parameters: { locale: "en" } };
