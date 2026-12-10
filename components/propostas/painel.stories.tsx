import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { useEffect, type CSSProperties } from "react";
import { GameCard } from "@/components/catalog/game-card";
import { ChatView } from "@/components/chat/chat-view";
import chatMeta, { Conversa } from "@/components/chat/chat-view.stories";
import { contrastRatio } from "@/lib/ui/contrast";

/**
 * Phase V · V2: tuning panel. The controls (Controls tab) change the theme tokens live on the REAL
 * catalog and chat; the box at the top has the values to copy into app/globals.css, with the
 * AA contrast of each pair recomputed. Storybook only: deleted when Phase V ends.
 */

/** Background textures to try (the app has the felt one on <body>, in app/globals.css). */
const TEXTURAS = {
  feltro:
    "radial-gradient(circle at 20% 0%, rgb(255 255 255 / 0.05), transparent 45%), repeating-radial-gradient(circle at 50% 50%, rgb(0 0 0 / 0.06) 0 1px, transparent 1px 4px)",
  madeira:
    "radial-gradient(ellipse at 30% 0%, rgb(255 220 170 / 0.06), transparent 55%), repeating-linear-gradient(91deg, rgb(255 255 255 / 0.025) 0 2px, transparent 2px 11px), repeating-linear-gradient(89deg, rgb(0 0 0 / 0.18) 0 1px, transparent 1px 37px)",
  nenhuma: "none",
} as const;
type Textura = keyof typeof TEXTURAS;

type Args = {
  fundo: string;
  card: string;
  destaque: string;
  balaoDoUsuario: string;
  citacao: string;
  texto: string;
  textoSecundario: string;
  campo: string;
  textura: Textura;
  cantos: number;
  tamanhoDoTexto: number;
  espacamento: number;
};

const DEFAULTS: Args = {
  fundo: "#1c140f",
  card: "#4a3426",
  destaque: "#f2a541",
  balaoDoUsuario: "#5aa2d6",
  citacao: "#ffc857",
  texto: "#f7eedd",
  textoSecundario: "#d7c6a8",
  campo: "#2a1f17",
  textura: "madeira",
  cantos: 1,
  tamanhoDoTexto: 100,
  espacamento: 1,
};

const GAMES = [
  {
    id: "rainbow-six-siege",
    name: "6: Siege — The Board Game",
    manualVersion: "1",
    language: "pt-BR",
    description: "Atacantes contra Defensores em cenários destrutíveis, baseado em Rainbow Six Siege.",
    minPlayers: 2,
    maxPlayers: 4,
    playTimeMinutes: 60,
    coverColors: ["#e8862c", "#2f6fb3"],
  },
  {
    id: "exemplo",
    name: "Jogo de Exemplo",
    manualVersion: "1ª edição (fictício)",
    language: "pt-BR",
    description: "Manual fictício para desenvolvimento e evals.",
    minPlayers: 2,
    maxPlayers: 4,
    playTimeMinutes: 30,
    coverColors: ["#3f7d5a", "#f2a541"],
  },
];

const INK = "#2b1f17";
const NAVY = "#0c1d2a";

function Pair({ label, fg, bg, min = 4.5 }: { label: string; fg: string; bg: string; min?: number }) {
  const ratio = contrastRatio(fg, bg);
  const ok = ratio >= min;
  return (
    <li style={{ color: ok ? "#9be7a8" : "#ff8a80" }}>
      {ok ? "✔" : "✘"} {label}: {ratio.toFixed(2)} (mínimo {min})
    </li>
  );
}

function Painel(a: Args) {
  // Tailwind sizes use rem: the text control scales the root font, like the browser zoom does.
  useEffect(() => {
    document.documentElement.style.fontSize = `${a.tamanhoDoTexto}%`;
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [a.tamanhoDoTexto]);

  const vars = {
    "--background": a.fundo,
    "--card": a.card,
    "--popover": a.card,
    "--primary": a.destaque,
    "--ring": a.destaque,
    "--secondary": a.balaoDoUsuario,
    "--accent": a.citacao,
    "--foreground": a.texto,
    "--card-foreground": a.texto,
    "--muted-foreground": a.textoSecundario,
    "--muted": a.campo,
    "--radius": `${a.cantos}rem`,
    "--spacing": `${0.25 * a.espacamento}rem`,
  } as CSSProperties;

  const css = Object.entries(vars)
    .map(([k, v]) => `  ${k}: ${v};`)
    .join("\n");

  return (
    <div style={{ ...vars, backgroundImage: TEXTURAS[a.textura] }} className="flex flex-wrap items-start gap-8 bg-background p-6 text-foreground">
      <section
        style={{ fontFamily: "ui-monospace, monospace", fontSize: 13, width: 340, flexShrink: 0 }}
        className=" rounded-lg border border-border bg-black/40 p-4"
      >
        <h2 style={{ fontFamily: "inherit" }} className="mb-2 font-bold">
          Valores para copiar (app/globals.css, :root)
        </h2>
        <pre className="whitespace-pre-wrap">{`:root {\n${css}\n}\n/* texto: ${a.tamanhoDoTexto}%; textura: ${a.textura} */`}</pre>
        <h2 style={{ fontFamily: "inherit" }} className="mt-4 mb-2 font-bold">
          Contraste (WCAG AA)
        </h2>
        <ul className="space-y-1">
          <Pair label="texto no fundo" fg={a.texto} bg={a.fundo} />
          <Pair label="texto no card" fg={a.texto} bg={a.card} />
          <Pair label="secundário no fundo" fg={a.textoSecundario} bg={a.fundo} />
          <Pair label="secundário no card" fg={a.textoSecundario} bg={a.card} />
          <Pair label="destaque no fundo" fg={a.destaque} bg={a.fundo} />
          <Pair label="destaque no card" fg={a.destaque} bg={a.card} />
          <Pair label="texto do botão" fg={INK} bg={a.destaque} />
          <Pair label="texto do balão do usuário" fg={NAVY} bg={a.balaoDoUsuario} />
          <Pair label="citação no fundo" fg={a.citacao} bg={a.fundo} />
          <Pair label="citação no card" fg={a.citacao} bg={a.card} />
          <Pair label="texto nos campos" fg={a.texto} bg={a.campo} />
          <Pair label="secundário nos campos" fg={a.textoSecundario} bg={a.campo} />
          <Pair label="borda no fundo" fg="#9c7650" bg={a.fundo} min={3} />
        </ul>
      </section>
      {/* Cards stacked as on a phone (the real grid picks columns from the window width). */}
      <section style={{ width: 375, flexShrink: 0 }} className="flex flex-col gap-4">
        {GAMES.map((game) => (
          <GameCard key={game.id} game={game} />
        ))}
      </section>
      <section style={{ width: 375, height: 740, flexShrink: 0 }} className="painel-chat overflow-hidden rounded-lg border border-border">
        {/* The chat fills the phone frame instead of the whole window (it uses h-dvh in the app). */}
        <style>{".painel-chat [data-slot=chat-view] { height: 100%; }"}</style>
        <ChatView {...chatMeta.args} {...Conversa.args} />
      </section>
    </div>
  );
}

const color = { control: { type: "color" as const, presetColors: Object.values(DEFAULTS).filter((v) => typeof v === "string") } };

const meta = {
  title: "Propostas/V2 · Painel de ajuste",
  id: "propostas-v2-painel",
  render: (args) => <Painel {...args} />,
  parameters: { layout: "fullscreen" },
  args: DEFAULTS,
  argTypes: {
    fundo: color,
    card: color,
    destaque: color,
    balaoDoUsuario: color,
    citacao: color,
    texto: color,
    textoSecundario: color,
    campo: color,
    textura: { control: { type: "inline-radio" as const }, options: Object.keys(TEXTURAS) },
    cantos: { control: { type: "range", min: 0, max: 2, step: 0.125 } },
    tamanhoDoTexto: { control: { type: "range", min: 87.5, max: 125, step: 6.25 } },
    espacamento: { control: { type: "range", min: 0.75, max: 1.5, step: 0.125 } },
  },
} satisfies Meta<Args>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Painel_: Story = { name: "Painel" };

/** Background candidates compared on 2026-12-09; the table top won and is now the default. */
export const FeltroVerde: Story = {
  name: "Fundo · Feltro verde (antes)",
  args: { fundo: "#10271f", card: "#3a2a1f", campo: "#183a2e", textura: "feltro" },
};
export const CarvaoQuente: Story = {
  name: "Fundo · Carvão quente",
  args: { fundo: "#171513", card: "#3a2a1f", campo: "#24201c", textura: "nenhuma" },
};
export const FeltroVinho: Story = {
  name: "Fundo · Feltro vinho",
  args: { fundo: "#2a1216", card: "#3a2a1f", campo: "#3a1c21", textura: "feltro" },
};
