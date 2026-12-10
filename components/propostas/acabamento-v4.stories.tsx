import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { ArrowLeft, BookOpen, Dices, KeyRound } from "lucide-react";

/**
 * Phase V · V4 (finishing touches): two versions for the user to compare. Each one has the site
 * icon (tab and home screen), the share image (Open Graph, 1200×630, shown scaled) and the
 * loading states (catalog and game page, on the phone). Proposal mockups only, texts typed here;
 * the chosen one becomes the real app/icon, opengraph-image and loading.tsx (tests first).
 * Deleted when Phase V ends.
 */

const GAMES = [
  { name: "Jogo de Exemplo", colors: ["#3f7d5a", "#f2a541"] },
  { name: "Outro Exemplo", colors: ["#5aa2d6", "#2b1f17"] },
  { name: "Mais um", colors: ["#c45a5a", "#f2a541"] },
];

/** A generic meeple outline (version 2's mark). */
function Meeple({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <path
        fill="currentColor"
        d="M32 6c-6 0-10 4.5-10 10 0 3 1.2 5.6 3.2 7.4C17 25 6 28 6 34c0 3 3 4.5 8 4.5h3L11 54c-.8 2.2.6 4 3 4h11l7-12 7 12h11c2.4 0 3.8-1.8 3-4l-6-15.5h3c5 0 8-1.5 8-4.5 0-6-11-9-19.2-10.6C40.8 21.6 42 19 42 16c0-5.5-4-10-10-10Z"
      />
    </svg>
  );
}

/* ---------- Icons ---------- */

function IconTile({ size, children, round = false }: { size: number; children: ReactNode; round?: boolean }) {
  return (
    <figure className="flex flex-col items-center gap-2">
      <div
        style={{ width: size, height: size }}
        className={`flex items-center justify-center overflow-hidden bg-muted shadow-piece ${round ? "rounded-full" : size > 40 ? "rounded-[22%]" : "rounded-md"}`}
      >
        {children}
      </div>
      <figcaption className="text-xs text-muted-foreground">{size}px</figcaption>
    </figure>
  );
}

function V1Mark({ size }: { size: number }) {
  return <Dices style={{ width: size * 0.62, height: size * 0.62 }} className="text-primary" strokeWidth={2.4} />;
}

function V2Mark({ size }: { size: number }) {
  return (
    <div style={{ width: size, height: size }} className="flex items-center justify-center bg-primary">
      <Meeple className="text-primary-foreground" />
    </div>
  );
}

function Icons({ mark }: { mark: (size: number) => ReactNode }) {
  return (
    <div className="flex items-end gap-6">
      <IconTile size={16}>{mark(16)}</IconTile>
      <IconTile size={32}>{mark(32)}</IconTile>
      <IconTile size={96}>{mark(96)}</IconTile>
      <IconTile size={180}>{mark(180)}</IconTile>
    </div>
  );
}

/** A browser tab, to see the icon where it lives. */
function Tab({ mark }: { mark: ReactNode }) {
  return (
    <div className="flex w-72 items-center gap-2 rounded-t-xl bg-muted px-3 py-2 text-sm">
      <span className="flex size-4 items-center justify-center overflow-hidden rounded-sm">{mark}</span>
      <span className="truncate">EasyBoardGame</span>
    </div>
  );
}

/* ---------- Share images (1200×630 at 50%) ---------- */

function OgFrame({ children }: { children: ReactNode }) {
  return (
    <div className="relative h-[315px] w-[600px] overflow-hidden rounded-xl border border-border/60 bg-background shadow-piece">
      {children}
    </div>
  );
}

function V1Og() {
  return (
    <OgFrame>
      <div className="absolute inset-x-8 bottom-0 grid h-40 grid-cols-3 gap-4">
        {GAMES.map((g) => (
          <div
            key={g.name}
            style={{ backgroundImage: `linear-gradient(135deg, ${g.colors.join(", ")})` }}
            className="translate-y-6 rounded-t-2xl opacity-80"
          />
        ))}
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-background via-background/80 to-transparent" />
      <div className="relative flex flex-col gap-3 p-8">
        <span className="flex items-center gap-3 text-4xl font-extrabold">
          <Dices aria-hidden className="size-10 text-primary" strokeWidth={2.4} />
          Easy<span className="-ml-3 text-primary">BoardGame</span>
        </span>
        <span className="max-w-md text-xl font-bold">Pergunte qualquer regra do jogo na mesa.</span>
        <span className="text-sm text-muted-foreground">Respostas do manual oficial, com a página.</span>
      </div>
    </OgFrame>
  );
}

function V2Og() {
  return (
    <OgFrame>
      <div className="flex h-full items-center gap-6 p-8">
        <div className="flex w-56 shrink-0 flex-col gap-3">
          <span className="flex size-14 items-center justify-center overflow-hidden rounded-2xl">
            <V2Mark size={56} />
          </span>
          <span className="text-3xl leading-tight font-extrabold">
            Easy<span className="text-primary">BoardGame</span>
          </span>
          <span className="text-sm text-muted-foreground">As regras do jogo, com a página do manual.</span>
        </div>
        <div className="relative flex flex-1 flex-col gap-2 rounded-2xl bg-card py-4 pr-4 pl-5 text-card-foreground shadow-piece">
          <div className="absolute inset-y-3 left-0 w-1.5 rounded-r-full bg-primary" />
          <strong className="text-base leading-snug">Posso comprar duas cartas no mesmo turno?</strong>
          <span className="text-sm leading-relaxed">
            Não. Você faz exatamente uma ação por turno{" "}
            <span className="inline-flex items-center gap-1 rounded-full border border-accent/70 px-1.5 text-xs text-accent">
              <BookOpen aria-hidden className="size-3" />
              §3 · p. 3
            </span>
          </span>
        </div>
      </div>
    </OgFrame>
  );
}

/* ---------- Loading (phone) ---------- */

function SiteBar({ mark }: { mark: ReactNode }) {
  return (
    <header className="flex h-14 items-center gap-2 border-b border-border/60 px-4">
      {mark}
      <strong className="font-extrabold">
        Easy<span className="text-primary">BoardGame</span>
      </strong>
    </header>
  );
}

/** Version 1: the boxes' shapes, pulsing gently (still for reduced motion). */
function V1LoadingCatalog() {
  return (
    <div className="flex min-h-screen flex-col text-foreground">
      <SiteBar mark={<Dices aria-hidden className="size-6 text-primary" />} />
      <main className="flex flex-col gap-4 px-4 py-6">
        <div className="h-8 w-3/4 animate-pulse rounded-lg bg-muted motion-reduce:animate-none" />
        <div className="h-4 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
        <div className="grid grid-cols-2 gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2 rounded-2xl bg-card p-2 pb-3 shadow-piece">
              <div className="aspect-[4/5] animate-pulse rounded-xl bg-muted motion-reduce:animate-none" />
              <div className="h-3 w-2/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

function V1LoadingGame() {
  return (
    <div className="flex min-h-screen flex-col text-foreground">
      <header className="flex min-h-16 items-center gap-2 border-b border-border/60 px-3">
        <ArrowLeft aria-hidden className="size-5" />
        <div className="flex flex-1 flex-col gap-1.5 px-1">
          <div className="h-5 w-40 animate-pulse rounded bg-muted motion-reduce:animate-none" />
          <div className="h-3 w-28 animate-pulse rounded bg-muted motion-reduce:animate-none" />
        </div>
        <KeyRound aria-hidden className="size-5 text-muted-foreground" />
      </header>
      <main className="flex flex-col gap-3 px-4 py-4">
        <div className="h-24 animate-pulse rounded-2xl bg-card shadow-piece motion-reduce:animate-none" />
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-12 animate-pulse rounded-xl border border-border/40 motion-reduce:animate-none" />
        ))}
      </main>
    </div>
  );
}

/** Version 2: a meeple hopping in place with a short line; reduced motion: still. */
function V2Loading({ text }: { text: string }) {
  return (
    <div className="flex min-h-screen flex-col text-foreground">
      <SiteBar
        mark={
          <span className="flex size-6 items-center justify-center overflow-hidden rounded-md">
            <V2Mark size={24} />
          </span>
        }
      />
      <main className="flex flex-1 flex-col items-center justify-center gap-4 pb-24">
        <Meeple className="size-14 animate-bounce text-primary motion-reduce:animate-none" />
        <p className="font-bold">{text}</p>
        <div className="h-1 w-24 overflow-hidden rounded-full bg-muted">
          <div className="h-full w-1/2 rounded-full bg-primary" />
        </div>
      </main>
    </div>
  );
}

/* ---------- Side by side ---------- */

function Phone({ title, story }: { title: string; story: string }) {
  return (
    <figure className="flex w-[398px] shrink-0 flex-col gap-2">
      <figcaption className="px-1 text-sm font-bold">{title}</figcaption>
      <iframe
        title={title}
        src={`iframe.html?id=propostas-v4-·-acabamento--${story}&viewMode=story`}
        className="h-[640px] w-[398px] rounded-[2rem] border-4 border-border bg-background"
      />
    </figure>
  );
}

function Version({
  title,
  description,
  icons,
  tab,
  og,
  phones,
}: {
  title: string;
  description: string;
  icons: ReactNode;
  tab: ReactNode;
  og: ReactNode;
  phones: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-extrabold">{title}</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">{description}</p>
      <div className="flex flex-wrap items-end gap-10">
        <div className="flex flex-col gap-3">
          <span className="text-sm font-bold">Ícone</span>
          {icons}
          {tab}
        </div>
        <div className="flex flex-col gap-3">
          <span className="text-sm font-bold">Imagem de compartilhamento (metade do tamanho)</span>
          {og}
        </div>
      </div>
      <span className="text-sm font-bold">Carregando, no celular</span>
      <div className="flex gap-6 overflow-x-auto">{phones}</div>
    </section>
  );
}

function LadoALado() {
  return (
    <div className="flex flex-col gap-10 p-6 text-foreground">
      <Version
        title="Versão 1 · Dado na mesa"
        description="Mantém o dado laranja do cabeçalho como marca. A imagem de compartilhamento mostra o nome grande sobre caixas de jogo. Carregando: o formato da tela em madeira, pulsando de leve (parado para quem reduz movimento)."
        icons={<Icons mark={(s) => <V1Mark size={s} />} />}
        tab={<Tab mark={<V1Mark size={16} />} />}
        og={<V1Og />}
        phones={
          <>
            <Phone title="Catálogo carregando" story="versao-1-carregando-catalogo" />
            <Phone title="Jogo carregando" story="versao-1-carregando-jogo" />
          </>
        }
      />
      <Version
        title="Versão 2 · Meeple"
        description="Uma marca nova: um meeple escuro num quadrado laranja, que lê melhor em 16px. A imagem de compartilhamento mostra uma ficha de regra de verdade, com a página. Carregando: o meeple pulando no lugar e uma frase curta (parado para quem reduz movimento)."
        icons={<Icons mark={(s) => <V2Mark size={s} />} />}
        tab={<Tab mark={<V2Mark size={16} />} />}
        og={<V2Og />}
        phones={
          <>
            <Phone title="Catálogo carregando" story="versao-2-carregando-catalogo" />
            <Phone title="Jogo carregando" story="versao-2-carregando-jogo" />
          </>
        }
      />
    </div>
  );
}

const meta = {
  title: "Propostas/V4 · Acabamento",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const LadoALadoTudo: Story = { render: () => <LadoALado /> };
export const Versao1CarregandoCatalogo: Story = { render: () => <V1LoadingCatalog /> };
export const Versao1CarregandoJogo: Story = { render: () => <V1LoadingGame /> };
export const Versao2CarregandoCatalogo: Story = { render: () => <V2Loading text="Arrumando a mesa…" /> };
export const Versao2CarregandoJogo: Story = { render: () => <V2Loading text="Abrindo o manual…" /> };
