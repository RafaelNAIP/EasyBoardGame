import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { BookOpen, Clock, Star, Users } from "lucide-react";
import { SiteHeader } from "@/components/brand/site-header";

/**
 * Phase V · V3, screen 1 (catalog): two versions for the user to compare, with the V2 theme
 * (tokens from app/globals.css). Proposal mockups only: not wired to anything, texts typed here.
 * The chosen one becomes the real catalog (tests first); this file is deleted when Phase V ends.
 * Besides the two real games, four made-up ones show how a fuller shelf looks.
 */

type Game = {
  name: string;
  desc: string;
  players: string;
  time: string;
  colors: [string, string];
  favorite?: boolean;
};

const GAMES: Game[] = [
  {
    name: "6: Siege — The Board Game",
    desc: "Atacantes contra Defensores em cenários destrutíveis, baseado em Tom Clancy's Rainbow Six Siege.",
    players: "2–4 jogadores",
    time: "60 min",
    colors: ["#e8862c", "#2f6fb3"],
    favorite: true,
  },
  {
    name: "Jogo de Exemplo",
    desc: "Manual fictício para desenvolvimento e evals. Substitua pelos manuais reais.",
    players: "2–4 jogadores",
    time: "30 min",
    colors: ["#3f7d5a", "#f2a541"],
  },
  // Made-up games, only to fill the shelf.
  {
    name: "Faróis do Norte",
    desc: "Guie navios pela costa acendendo faróis antes da tempestade.",
    players: "1–4 jogadores",
    time: "45 min",
    colors: ["#2f6fb3", "#f4d35e"],
  },
  {
    name: "Mercado de Especiarias",
    desc: "Troque, negocie e monte as receitas mais valiosas da feira.",
    players: "2–5 jogadores",
    time: "40 min",
    colors: ["#c0503f", "#f2a541"],
  },
  {
    name: "Colmeia",
    desc: "Peças hexagonais, abelhas operárias e uma rainha exigente.",
    players: "2 jogadores",
    time: "20 min",
    colors: ["#f4d35e", "#7a5230"],
  },
  {
    name: "Trilhos & Vales",
    desc: "Ligue cidades com ferrovias e dispute as rotas mais longas.",
    players: "2–6 jogadores",
    time: "90 min",
    colors: ["#3f7d5a", "#2f6fb3"],
  },
];

const cover = (g: Game) => ({
  backgroundImage: `radial-gradient(circle at 25% 20%, rgb(255 255 255 / 0.25), transparent 55%), linear-gradient(135deg, ${g.colors.join(", ")})`,
});

function StarButton({ on, className = "" }: { on?: boolean; className?: string }) {
  return (
    <span
      className={`flex size-10 items-center justify-center rounded-full bg-card text-card-foreground shadow-piece ${className}`}
    >
      <Star aria-hidden className={`size-5 ${on ? "fill-accent text-accent" : ""}`} />
    </span>
  );
}

function Details({ g, compact = false }: { g: Game; compact?: boolean }) {
  return (
    <div className={`flex flex-wrap gap-x-3 gap-y-1 ${compact ? "text-xs" : "text-sm"}`}>
      <span className="flex items-center gap-1">
        <Users aria-hidden className="size-4 text-accent" />
        {g.players}
      </span>
      <span className="flex items-center gap-1">
        <Clock aria-hidden className="size-4 text-accent" />
        {g.time}
      </span>
      {!compact && (
        <span className="flex items-center gap-1">
          <BookOpen aria-hidden className="size-4 text-accent" />
          Manual em português
        </span>
      )}
    </div>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen text-foreground">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 pt-8 pb-10 md:px-6 md:pt-12">{children}</main>
    </div>
  );
}

function Hero({ short = false }: { short?: boolean }) {
  return (
    <div className="mb-6 max-w-2xl space-y-2">
      <h1 className="text-2xl font-extrabold tracking-tight md:text-3xl">Qual jogo está na mesa?</h1>
      <p className="text-muted-foreground">
        {short
          ? "Escolha o jogo e pergunte qualquer regra, com a página do manual."
          : "Escolha o jogo e pergunte qualquer regra. As respostas saem do manual oficial, com a seção e a página para você conferir."}
      </p>
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 mt-8 text-lg font-extrabold first:mt-0">{children}</h2>;
}

/* ---------- Versão 1 · Caixas na prateleira ---------- */

function BoxCard({ g }: { g: Game }) {
  return (
    <div className="group relative flex flex-col rounded-2xl bg-card p-2 pb-3 text-card-foreground shadow-piece transition-transform hover:-translate-y-1">
      <div
        style={cover(g)}
        className="relative flex aspect-[4/5] items-end overflow-hidden rounded-xl p-3 md:aspect-[4/3]"
      >
        {/* Dark band at the bottom so the printed name reads on any cover color. */}
        <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 to-transparent" />
        <h3 className="relative text-base font-extrabold leading-tight text-white drop-shadow md:text-xl">
          {g.name}
        </h3>
      </div>
      <StarButton on={g.favorite} className="absolute top-3 right-3" />
      <div className="flex flex-1 flex-col gap-2 px-1 pt-3">
        <p className="hidden text-sm text-muted-foreground md:line-clamp-2">{g.desc}</p>
        <Details g={g} compact />
      </div>
    </div>
  );
}

function Versao1() {
  const favorites = GAMES.filter((g) => g.favorite);
  return (
    <Page>
      <Hero short />
      <SectionTitle>Seus favoritos</SectionTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {favorites.map((g) => (
          <BoxCard key={g.name} g={g} />
        ))}
      </div>
      <SectionTitle>Todos os jogos</SectionTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
        {GAMES.map((g) => (
          <BoxCard key={g.name} g={g} />
        ))}
      </div>
    </Page>
  );
}

/* ---------- Versão 2 · Fichas de jogo ---------- */

function RowCard({ g }: { g: Game }) {
  return (
    <div className="group relative flex items-start gap-3 rounded-2xl bg-card p-3 text-card-foreground shadow-piece transition-transform hover:-translate-y-0.5">
      <div style={cover(g)} className="size-20 shrink-0 rounded-xl md:size-24" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5 pr-10">
        <h3 className="text-base font-extrabold leading-snug md:text-lg">{g.name}</h3>
        <p className="line-clamp-2 text-sm text-muted-foreground">{g.desc}</p>
        <Details g={g} compact />
      </div>
      <StarButton on={g.favorite} className="absolute top-3 right-3 size-9 shadow-none" />
    </div>
  );
}

function FavoriteChip({ g }: { g: Game }) {
  return (
    <span className="flex shrink-0 items-center gap-2 rounded-full bg-card py-1.5 pr-4 pl-1.5 text-sm font-bold text-card-foreground shadow-piece">
      <span style={cover(g)} className="size-8 rounded-full" />
      {g.name}
    </span>
  );
}

function Versao2() {
  const favorites = GAMES.filter((g) => g.favorite);
  return (
    <Page>
      <Hero />
      <SectionTitle>Seus favoritos</SectionTitle>
      {/* Favorites as quick chips: one tap back to the game you play the most. */}
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-2">
        {favorites.map((g) => (
          <FavoriteChip key={g.name} g={g} />
        ))}
      </div>
      <SectionTitle>Todos os jogos</SectionTitle>
      <div className="grid gap-3 md:grid-cols-2">
        {GAMES.map((g) => (
          <RowCard key={g.name} g={g} />
        ))}
      </div>
    </Page>
  );
}

/* ---------- Side by side (phones) ---------- */

/**
 * Each phone is an iframe with the single story: Tailwind's md: breakpoints follow the window
 * width, so only a real 390px viewport shows the phone layout.
 */
function PhoneFrame({ title, note, story }: { title: string; note: string; story: string }) {
  return (
    <figure className="flex w-[398px] shrink-0 flex-col gap-2">
      <figcaption className="min-h-12 px-1">
        <strong className="text-base">{title}</strong>
        <span className="block text-sm text-muted-foreground">{note}</span>
      </figcaption>
      <iframe
        title={title}
        src={`iframe.html?id=propostas-v3-·-catálogo--${story}&viewMode=story`}
        className="h-[852px] w-[398px] rounded-[2rem] border-4 border-border bg-background"
      />
    </figure>
  );
}

const NOTES = {
  v1: "A capa é a caixa do jogo, com o nome impresso nela. Dois por linha no celular; mais visual, menos texto.",
  v2: "Uma ficha por linha: capa pequena, nome, resumo e detalhes. Cabe mais jogo na tela; favoritos viram atalhos no topo.",
};

function LadoALado() {
  return (
    <div className="flex gap-8 overflow-x-auto p-6 text-foreground">
      <PhoneFrame title="Versão 1 · Caixas na prateleira" note={NOTES.v1} story="versao-1-caixas" />
      <PhoneFrame title="Versão 2 · Fichas de jogo" note={NOTES.v2} story="versao-2-fichas" />
    </div>
  );
}

const meta = {
  title: "Propostas/V3 · Catálogo",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CelularLadoALado: Story = { render: () => <LadoALado /> };
export const Versao1Caixas: Story = { render: () => <Versao1 /> };
export const Versao2Fichas: Story = { render: () => <Versao2 /> };
