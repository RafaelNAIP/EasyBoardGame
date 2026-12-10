import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { ArrowLeft, ArrowUp, BookOpen, KeyRound, ThumbsDown, ThumbsUp } from "lucide-react";

/**
 * Phase V · V3, screen 2 (game page and chat): two versions for the user to compare, with the V2
 * theme tokens. Proposal mockups only: not wired to anything, texts typed here. The chosen one
 * becomes the real chat (tests first); this file is deleted when Phase V ends. The key is assumed
 * saved: the key screen is the next V3 step.
 */

const GAME = {
  name: "Jogo de Exemplo",
  edition: "Manual: 1ª edição (fictício)",
  colors: ["#3f7d5a", "#f2a541"],
  credit: "Manual de EasyBoardGame (manual fictício), sob a licença CC0-1.0.",
};

const QA = [
  {
    q: "Quantas moedas cada jogador recebe no começo?",
    a: (
      <>
        Cada jogador recebe <strong>5 cartas</strong> e <strong>3 [moeda]</strong> na preparação. O
        jogador mais novo começa.
      </>
    ),
    cite: "§2 · p. 2",
  },
  {
    q: "Posso comprar carta no turno de outro jogador?",
    a: <>Não. Você só compra cartas na fase de compra do seu próprio turno.</>,
    cite: "§3.1 · p. 3",
  },
];

const SUGGESTIONS = ["Como se prepara o jogo?", "Como se vence?", "O que faço no meu turno?"];

const cover = { backgroundImage: `linear-gradient(135deg, ${GAME.colors.join(", ")})` };

function Input() {
  return (
    <div className="sticky bottom-0 border-t border-border/60 bg-background/95 px-3 pt-3 pb-4 backdrop-blur">
      <div className="flex items-center gap-2">
        <span className="flex min-h-11 flex-1 items-center rounded-xl border border-input bg-muted px-4 text-muted-foreground">
          Pergunte uma regra…
        </span>
        <span className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-piece">
          <ArrowUp aria-hidden className="size-5" />
        </span>
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">{GAME.credit}</p>
    </div>
  );
}

function Chips() {
  return (
    <div className="flex flex-wrap justify-center gap-2">
      {SUGGESTIONS.map((s) => (
        <span
          key={s}
          className="rounded-full bg-card px-3 py-2 text-sm font-bold text-card-foreground shadow-piece"
        >
          {s}
        </span>
      ))}
    </div>
  );
}

function Feedback({ onCream = false }: { onCream?: boolean }) {
  const tone = onCream ? "text-background/70" : "text-muted-foreground";
  return (
    <span className={`flex gap-3 ${tone}`}>
      <ThumbsUp aria-hidden className="size-4" />
      <ThumbsDown aria-hidden className="size-4" />
    </span>
  );
}

function Screen({ header, children }: { header: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col text-foreground">
      {header}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-5">{children}</main>
      <div className="mx-auto w-full max-w-3xl">
        <Input />
      </div>
    </div>
  );
}

/* ---------- Versão 1 · Conversa na mesa ---------- */

function Header1() {
  return (
    <header className="sticky top-0 z-10 bg-background/95 backdrop-blur">
      {/* Thin strip with the game's cover colors: you know at a glance which table you are at. */}
      <div style={cover} className="h-1.5" />
      <div className="mx-auto flex h-14 max-w-3xl items-center gap-3 px-3">
        <ArrowLeft aria-hidden className="size-5" />
        <span style={cover} className="size-9 shrink-0 rounded-lg shadow-piece" />
        <div className="min-w-0 flex-1">
          <strong className="block truncate leading-tight">{GAME.name}</strong>
          <span className="block truncate text-xs text-muted-foreground">{GAME.edition}</span>
        </div>
        <KeyRound aria-hidden className="size-5" />
      </div>
    </header>
  );
}

function Versao1({ answered }: { answered: boolean }) {
  return (
    <Screen header={<Header1 />}>
      {answered ? (
        QA.map((m) => (
          <div key={m.q} className="flex flex-col gap-3">
            <p className="max-w-[85%] self-end rounded-2xl rounded-br-md bg-secondary px-4 py-3 text-secondary-foreground">
              {m.q}
            </p>
            {/* The answer on a cream card, like a printed rule card on the table. */}
            <div className="max-w-[90%] self-start rounded-2xl rounded-bl-md bg-foreground px-4 py-3 text-background shadow-piece">
              <p className="leading-relaxed">
                {m.a}{" "}
                <span className="inline-flex items-center gap-1 rounded-full bg-background px-2 py-0.5 text-sm font-bold text-accent">
                  <BookOpen aria-hidden className="size-3.5" />
                  {m.cite}
                </span>
              </p>
              <div className="mt-2 flex justify-end">
                <Feedback onCream />
              </div>
            </div>
          </div>
        ))
      ) : (
        <div className="my-auto flex flex-col items-center gap-4 text-center">
          <span style={cover} className="size-20 rounded-2xl shadow-piece" />
          <h1 className="text-xl font-extrabold">Pergunte qualquer regra de {GAME.name}</h1>
          <p className="max-w-sm text-muted-foreground">
            Respondo só com o que está no manual e mostro a seção e a página de onde tirei.
          </p>
          <Chips />
        </div>
      )}
    </Screen>
  );
}

/* ---------- Versão 2 · Fichas de regra ---------- */

function Header2() {
  return (
    <header className="sticky top-0 z-10">
      {/* The cover as a band behind the title, faded into the table. */}
      <div style={cover} className="relative">
        <div className="absolute inset-0 bg-gradient-to-b from-background/40 to-background" />
        <div className="relative mx-auto flex max-w-3xl items-end gap-3 px-3 pt-3 pb-3">
          <ArrowLeft aria-hidden className="mb-1 size-5" />
          <div className="min-w-0 flex-1">
            <strong className="block truncate text-xl font-extrabold leading-tight">{GAME.name}</strong>
            <span className="block truncate text-xs text-muted-foreground">{GAME.edition}</span>
          </div>
          <KeyRound aria-hidden className="mb-1 size-5" />
        </div>
      </div>
    </header>
  );
}

function Versao2({ answered }: { answered: boolean }) {
  return (
    <Screen header={<Header2 />}>
      {answered ? (
        QA.map((m) => (
          <article key={m.q} className="relative rounded-2xl bg-card text-card-foreground shadow-piece">
            {/* Accent edge: the rule card's spine. */}
            <div className="absolute inset-y-3 left-0 w-1.5 rounded-r-full bg-primary" />
            <div className="flex flex-col gap-2 px-5 py-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-extrabold leading-snug">{m.q}</h2>
                <span className="flex shrink-0 items-center gap-1 rounded-md border border-accent/60 px-2 py-0.5 text-xs font-bold text-accent">
                  <BookOpen aria-hidden className="size-3.5" />
                  {m.cite}
                </span>
              </div>
              <p className="leading-relaxed">{m.a}</p>
              <div className="flex justify-end">
                <Feedback />
              </div>
            </div>
          </article>
        ))
      ) : (
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl bg-card p-5 text-card-foreground shadow-piece">
            <h1 className="text-lg font-extrabold">O que você quer saber?</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Cada resposta vira uma ficha com a seção e a página do manual.
            </p>
          </div>
          <p className="text-sm font-bold text-muted-foreground">Comece por aqui</p>
          <div className="flex flex-col gap-2">
            {SUGGESTIONS.map((s) => (
              <span
                key={s}
                className="flex items-center justify-between rounded-xl border border-border/60 px-4 py-3 font-bold"
              >
                {s}
                <ArrowUp aria-hidden className="size-4 rotate-45 text-accent" />
              </span>
            ))}
          </div>
        </div>
      )}
    </Screen>
  );
}

/* ---------- Side by side (phones, real 390px viewports) ---------- */

function Phone({ title, story }: { title: string; story: string }) {
  return (
    <figure className="flex w-[398px] shrink-0 flex-col gap-2">
      <figcaption className="px-1 text-sm font-bold">{title}</figcaption>
      <iframe
        title={title}
        src={`iframe.html?id=propostas-v3-·-chat--${story}&viewMode=story`}
        className="h-[860px] w-[398px] rounded-[2rem] border-4 border-border bg-background"
      />
    </figure>
  );
}

function LadoALado() {
  return (
    <div className="flex flex-col gap-8 p-6 text-foreground">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 1 · Conversa na mesa</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Balões de conversa. A resposta vem num cartão creme, como uma carta de regra na mesa; a faixa
          no topo e a miniatura têm as cores da capa do jogo.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Vazio" story="versao-1-vazio" />
          <Phone title="Com respostas" story="versao-1-resposta" />
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 2 · Fichas de regra</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Cada pergunta vira uma ficha: a pergunta como título, a página do manual como etiqueta e a
          resposta embaixo. Parece consultar o livro de regras; o topo tem a capa do jogo esmaecida.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Vazio" story="versao-2-vazio" />
          <Phone title="Com respostas" story="versao-2-resposta" />
        </div>
      </section>
    </div>
  );
}

const meta = {
  title: "Propostas/V3 · Chat",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CelularLadoALado: Story = { render: () => <LadoALado /> };
export const Versao1Vazio: Story = { render: () => <Versao1 answered={false} /> };
export const Versao1Resposta: Story = { render: () => <Versao1 answered /> };
export const Versao2Vazio: Story = { render: () => <Versao2 answered={false} /> };
export const Versao2Resposta: Story = { render: () => <Versao2 answered /> };
