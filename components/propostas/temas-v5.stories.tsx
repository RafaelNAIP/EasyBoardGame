import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { ChatView, type ChatViewProps } from "@/components/chat/chat-view";
import chatMeta, { Conversa } from "@/components/chat/chat-view.stories";
import { contrastRatio } from "@/lib/core/contrast";
import { BASE_THEME, CONTRAST_PAIRS, themeContrastFailures, type GameTheme } from "@/lib/core/theme";
import { FRIENDLY_ERRORS } from "@/lib/llm/friendly-errors";

/**
 * Phase V · V5 (theme per game): two theme proposals per game, next to the base theme, on the
 * real ChatView (an answer with citations and a key error, so every token shows). Each frame
 * measures its own AA contrast with the same check the catalog runs. The chosen theme goes into
 * the game's meta.json "theme". Proposal mockups only; deleted when Phase V ends.
 */

interface Proposal {
  label: string;
  theme?: GameTheme;
}

interface GameProposals {
  name: string;
  manualVersion: string;
  coverColors: string[];
  proposals: Proposal[];
}

const EXEMPLO: GameProposals = {
  name: "Jogo de Exemplo",
  manualVersion: "1ª edição (fictício)",
  coverColors: ["#3f7d5a", "#f2a541"],
  proposals: [
    { label: "Tema base (madeira)" },
    {
      label: "A · Feltro verde",
      theme: { background: "#0f2a1d", card: "#1a3d2b", popover: "#1a3d2b", muted: "#16382a", border: "#5f9b78", input: "#5f9b78" },
    },
    {
      label: "B · Madeira com verde",
      theme: { primary: "#7fcf9a", ring: "#7fcf9a", "primary-foreground": "#0f2a1d" },
    },
  ],
};

const SIEGE: GameProposals = {
  name: "6: Siege — The Board Game",
  manualVersion: "Manual de regras oficial PT-BR (sem versão)",
  coverColors: ["#e8862c", "#2f6fb3"],
  proposals: [
    { label: "Tema base (madeira)" },
    {
      label: "A · Azul-noite tático",
      theme: {
        background: "#0d1620",
        card: "#1c2b3d",
        popover: "#1c2b3d",
        muted: "#142030",
        primary: "#e8862c",
        ring: "#e8862c",
        border: "#5b7a99",
        input: "#5b7a99",
      },
    },
    {
      label: "B · Concreto e laranja",
      theme: {
        background: "#151515",
        card: "#2a2a2a",
        popover: "#2a2a2a",
        muted: "#1f1f1f",
        primary: "#e8862c",
        ring: "#e8862c",
        border: "#7a7a7a",
        input: "#7a7a7a",
        secondary: "#6fa8e0",
      },
    },
  ],
};

/** Lowest text contrast (4.5 pairs) of the mix, to show next to each proposal. */
function lowestTextContrast(theme: GameTheme | undefined): number {
  const colors = { ...BASE_THEME, ...theme };
  return Math.min(...CONTRAST_PAIRS.filter(([, , min]) => min === 4.5).map(([fg, bg]) => contrastRatio(colors[fg], colors[bg])));
}

function Frame({ game, proposal }: { game: GameProposals; proposal: Proposal }) {
  const failures = themeContrastFailures(proposal.theme ?? {});
  const args = { ...chatMeta.args, ...Conversa.args } as ChatViewProps;
  return (
    <figure className="flex flex-col gap-2">
      <figcaption className="text-sm font-bold text-[#f7eedd]">
        {proposal.label}
        <span className="ml-2 font-normal text-[#d7c6a8]">
          {failures.length === 0 ? "passa no AA" : `${failures.length} pares abaixo do AA`} · menor texto{" "}
          {lowestTextContrast(proposal.theme).toFixed(2)}
        </span>
      </figcaption>
      <div className="v5-frame h-[700px] w-[390px] overflow-hidden rounded-2xl">
        <ChatView
          {...args}
          game={{ name: game.name, manualVersion: game.manualVersion, coverColors: game.coverColors, theme: proposal.theme }}
          status="error"
          errorMessage={FRIENDLY_ERRORS.keyRejected}
          errorKind="keyRejected"
        />
      </div>
    </figure>
  );
}

function Board({ game }: { game: GameProposals }) {
  return (
    <div className="flex gap-6 bg-[#120c08] p-6">
      {/* The real ChatView fills the screen (h-dvh); here each frame sets the height. */}
      <style>{".v5-frame > [data-slot=chat-view] { height: 100%; }"}</style>
      {game.proposals.map((p) => (
        <Frame key={p.label} game={game} proposal={p} />
      ))}
    </div>
  );
}

const meta = {
  title: "Propostas/V5 · Tema por jogo",
  parameters: { layout: "fullscreen" },
} satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const JogoDeExemplo: Story = { render: () => <Board game={EXEMPLO} /> };
export const Siege: Story = { render: () => <Board game={SIEGE} /> };
