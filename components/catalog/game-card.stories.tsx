import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { GameCard } from "./game-card";

const meta = {
  title: "Catálogo/GameCard",
  component: GameCard,
  args: {
    game: {
      id: "azul",
      name: "Azul",
      manualVersion: "2ª ed.",
      language: "pt-BR",
      description: "Monte o mosaico mais bonito do palácio.",
      minPlayers: 2,
      maxPlayers: 4,
      playTimeMinutes: 45,
    },
  },
} satisfies Meta<typeof GameCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Completo: Story = {};
export const SoObrigatorios: Story = {
  args: { game: { id: "exemplo", name: "Jogo de Exemplo", manualVersion: "1ª ed.", language: "pt-BR" } },
};
export const NumeroFixoDeJogadores: Story = {
  args: {
    game: { id: "duelo", name: "Duelo", manualVersion: "1ª ed.", language: "pt-BR", minPlayers: 2, maxPlayers: 2 },
  },
};
export const SoMinimo: Story = {
  args: { game: { id: "festa", name: "Festa", manualVersion: "1ª ed.", language: "pt-BR", minPlayers: 3 } },
};
export const SoMaximo: Story = {
  args: { game: { id: "solo", name: "Solo", manualVersion: "1ª ed.", language: "pt-BR", maxPlayers: 4 } },
};
export const NomeLongo: Story = {
  args: {
    game: {
      id: "longo",
      name: "As Incríveis Aventuras dos Exploradores do Arquipélago Perdido: Edição de Colecionador",
      manualVersion: "1ª ed.",
      language: "pt-BR",
      description: "Uma descrição bem longa para conferir como o card quebra linhas em telas estreitas de celular.",
    },
  },
};

/** English version of the site: same game, players and time in English. */
export const EmIngles: Story = { parameters: { locale: "en" } };
export const ComCoresDoManual: Story = {
  args: {
    game: {
      id: "rainbow-six-siege",
      name: "6: Siege — The Board Game",
      manualVersion: "1",
      language: "pt-BR",
      description: "Atacantes contra Defensores em cenários destrutíveis.",
      minPlayers: 2,
      maxPlayers: 4,
      playTimeMinutes: 60,
      // Team colors from the manual (orange and blue tokens).
      coverColors: ["#e8862c", "#2f6fb3"],
    },
  },
};

/** Login on: the star is a button beside the card's link (not inside it). */
export const ComEstrela: Story = {
  args: { favorite: { pressed: false, onToggle: fn() } },
};

/** A favorite game: the star is filled and aria-pressed is true. */
export const Favoritado: Story = {
  args: { favorite: { pressed: true, onToggle: fn() } },
};

export const ComEstrelaEmIngles: Story = {
  ...ComEstrela,
  parameters: { locale: "en" },
};
