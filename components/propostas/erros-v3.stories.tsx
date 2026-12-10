import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { AlertTriangle, ArrowLeft, ArrowUp, Dices, KeyRound, RotateCcw, SearchX } from "lucide-react";

/**
 * Phase V · V3, screen 4 (errors and empty states): two versions for the user to compare, each
 * with the three cases the site has today: a chat error (the key one, with a shortcut to the key
 * panel), the "game not found" page and the empty catalog. Proposal mockups only, texts typed
 * here; the chosen one becomes the real ErrorState / EmptyState (tests first). Deleted when
 * Phase V ends.
 */

const cover = { backgroundImage: "linear-gradient(135deg, #3f7d5a, #f2a541)" };
const GAMES = [
  { name: "Jogo de Exemplo", colors: ["#3f7d5a", "#f2a541"] },
  { name: "Outro Exemplo", colors: ["#5aa2d6", "#2b1f17"] },
];

function ChatHeader() {
  return (
    <header className="relative overflow-hidden border-b border-border/60">
      <div style={cover} className="absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-b from-background/40 to-background" />
      <div className="relative flex min-h-16 items-center gap-2 px-3">
        <ArrowLeft aria-hidden className="size-5" />
        <div className="min-w-0 flex-1 px-1">
          <strong className="block truncate text-xl font-extrabold leading-tight">Jogo de Exemplo</strong>
          <span className="block truncate text-xs text-muted-foreground">Manual: 1ª edição (fictício)</span>
        </div>
        <KeyRound aria-hidden className="size-5" />
      </div>
    </header>
  );
}

function SiteHeader() {
  return (
    <header className="flex min-h-14 items-center gap-2 border-b border-border/60 px-4">
      <Dices aria-hidden className="size-6 text-primary" />
      <strong className="font-extrabold">EasyBoardGame</strong>
    </header>
  );
}

function ChatInput() {
  return (
    <div className="flex gap-2 border-t border-border/60 px-4 py-3">
      <span className="flex min-h-11 flex-1 items-center rounded-full border border-border/60 bg-muted px-4 text-muted-foreground">
        Pergunte uma regra…
      </span>
      <span className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <ArrowUp aria-hidden className="size-5" />
      </span>
    </div>
  );
}

function Screen({ header, children, footer }: { header: ReactNode; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col text-foreground">
      {header}
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">{children}</main>
      {footer}
    </div>
  );
}

function Spine({ className = "bg-primary" }: { className?: string }) {
  return <div className={`absolute inset-y-3 left-0 w-1.5 rounded-r-full ${className}`} />;
}

const QUESTION = "posso comprar duas cartas no mesmo turno?";
const KEY_ERROR = "A Anthropic não aceitou essa chave. Confira se ela está certa e ativa.";

function PrimaryButton({ children }: { children: ReactNode }) {
  return (
    <span className="flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 font-bold text-primary-foreground shadow-piece">
      {children}
    </span>
  );
}

function OutlineButton({ children }: { children: ReactNode }) {
  return (
    <span className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 font-bold">{children}</span>
  );
}

/* ---------- Versão 1 · Na própria ficha ---------- */

/** The error takes the answer's place in the question's rule card; the spine turns red. */
function V1Chat() {
  return (
    <Screen header={<ChatHeader />} footer={<ChatInput />}>
      <div className="relative flex flex-col gap-3 rounded-2xl bg-card py-4 pr-4 pl-5 text-card-foreground shadow-piece">
        <Spine className="bg-destructive" />
        <p className="text-base font-extrabold leading-snug">{QUESTION}</p>
        <div className="flex gap-2">
          <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
          <div>
            <p className="font-bold text-destructive">Não consegui responder</p>
            <p className="text-[0.95rem]">{KEY_ERROR}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PrimaryButton>
            <KeyRound aria-hidden className="size-4" />
            Abrir chave e modelo
          </PrimaryButton>
          <OutlineButton>
            <RotateCcw aria-hidden className="size-4" />
            Tentar de novo
          </OutlineButton>
        </div>
      </div>
    </Screen>
  );
}

/** An empty game box, dashed like a missing piece. */
function EmptyBox({ mark }: { mark?: ReactNode }) {
  return (
    <div className="flex aspect-[4/5] items-center justify-center rounded-xl border-2 border-dashed border-border/70 text-border">
      {mark}
    </div>
  );
}

function V1NotFound() {
  return (
    <Screen header={<SiteHeader />}>
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4 pt-6 text-center">
        <div className="w-40">
          <EmptyBox mark={<span className="text-6xl font-extrabold">?</span>} />
        </div>
        <h1 className="text-2xl font-extrabold">Esse jogo não está no catálogo</h1>
        <p className="text-muted-foreground">Confira o endereço ou escolha um dos jogos disponíveis.</p>
        <PrimaryButton>Ver o catálogo</PrimaryButton>
      </div>
    </Screen>
  );
}

function V1EmptyCatalog() {
  return (
    <Screen header={<SiteHeader />}>
      <h1 className="text-2xl font-extrabold">Qual jogo está na mesa?</h1>
      <div className="relative">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <EmptyBox />
          <EmptyBox />
          <EmptyBox />
          <EmptyBox />
        </div>
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center">
          <p className="rounded-2xl bg-card px-5 py-4 text-card-foreground shadow-piece">
            <strong className="block text-lg font-extrabold">Nenhum jogo no catálogo ainda</strong>
            <span className="text-sm text-muted-foreground">
              Os manuais aparecem aqui assim que forem adicionados.
            </span>
          </p>
        </div>
      </div>
    </Screen>
  );
}

/* ---------- Versão 2 · Aviso na mesa ---------- */

/** The question card stays (no answer yet); the error is a notice docked above the input. */
function V2Chat() {
  return (
    <Screen
      header={<ChatHeader />}
      footer={
        <div>
          <div role="presentation" className="mx-4 mb-2 flex items-start gap-3 rounded-2xl border border-destructive/60 bg-muted p-3">
            <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
            <div className="min-w-0 flex-1">
              <p className="text-sm">{KEY_ERROR}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">
                <span className="text-primary underline underline-offset-4">Abrir chave e modelo</span>
                <span className="underline underline-offset-4">Tentar de novo</span>
              </div>
            </div>
          </div>
          <ChatInput />
        </div>
      }
    >
      <div className="relative flex flex-col gap-2 rounded-2xl bg-card py-4 pr-4 pl-5 text-card-foreground shadow-piece">
        <Spine className="bg-border" />
        <p className="text-base font-extrabold leading-snug">{QUESTION}</p>
        <p className="text-sm text-muted-foreground">Sem resposta.</p>
      </div>
    </Screen>
  );
}

function V2NotFound() {
  return (
    <Screen header={<SiteHeader />}>
      <div className="relative flex flex-col gap-2 rounded-2xl bg-card py-5 pr-5 pl-6 text-card-foreground shadow-piece">
        <Spine />
        <SearchX aria-hidden className="size-8 text-accent" />
        <h1 className="text-2xl font-extrabold">Esse jogo não está no catálogo</h1>
        <p className="text-muted-foreground">Confira o endereço ou escolha um destes:</p>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {GAMES.map((g) => (
          <div
            key={g.name}
            style={{ backgroundImage: `linear-gradient(135deg, ${g.colors.join(", ")})` }}
            className="relative flex aspect-[4/5] items-end overflow-hidden rounded-xl p-3"
          >
            <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-background/90 via-background/50 to-transparent" />
            <strong className="relative font-extrabold">{g.name}</strong>
          </div>
        ))}
      </div>
      <span className="self-start text-sm font-bold text-primary underline underline-offset-4">
        Ver o catálogo inteiro
      </span>
    </Screen>
  );
}

function V2EmptyCatalog() {
  return (
    <Screen header={<SiteHeader />}>
      <h1 className="text-2xl font-extrabold">Qual jogo está na mesa?</h1>
      <div className="relative flex flex-col gap-2 rounded-2xl bg-card py-5 pr-5 pl-6 text-card-foreground shadow-piece">
        <Spine />
        <Dices aria-hidden className="size-8 text-accent" />
        <h2 className="text-lg font-extrabold">Nenhum jogo no catálogo ainda</h2>
        <p className="text-sm text-muted-foreground">Os manuais aparecem aqui assim que forem adicionados.</p>
      </div>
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
        src={`iframe.html?id=propostas-v3-·-erros--${story}&viewMode=story`}
        className="h-[760px] w-[398px] rounded-[2rem] border-4 border-border bg-background"
      />
    </figure>
  );
}

function LadoALado() {
  return (
    <div className="flex flex-col gap-8 p-6 text-foreground">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 1 · Na própria ficha</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          O erro do chat toma o lugar da resposta na ficha da pergunta, com a lombada vermelha e os botões
          ali mesmo. &ldquo;Não encontrado&rdquo; e o catálogo vazio mostram caixas de jogo tracejadas, como
          peças que faltam na mesa.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Erro no chat (chave)" story="versao-1-chat" />
          <Phone title="Jogo não encontrado" story="versao-1-nao-encontrado" />
          <Phone title="Catálogo vazio" story="versao-1-catalogo-vazio" />
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 2 · Aviso na mesa</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          A ficha da pergunta fica &ldquo;sem resposta&rdquo; e o erro vira um aviso acima do campo, perto de
          onde a pessoa vai agir. &ldquo;Não encontrado&rdquo; já oferece os jogos do catálogo; o catálogo
          vazio é uma ficha com a lombada.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Erro no chat (chave)" story="versao-2-chat" />
          <Phone title="Jogo não encontrado" story="versao-2-nao-encontrado" />
          <Phone title="Catálogo vazio" story="versao-2-catalogo-vazio" />
        </div>
      </section>
    </div>
  );
}

const meta = {
  title: "Propostas/V3 · Erros",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CelularLadoALado: Story = { render: () => <LadoALado /> };
export const Versao1Chat: Story = { render: () => <V1Chat /> };
export const Versao1NaoEncontrado: Story = { render: () => <V1NotFound /> };
export const Versao1CatalogoVazio: Story = { render: () => <V1EmptyCatalog /> };
export const Versao2Chat: Story = { render: () => <V2Chat /> };
export const Versao2NaoEncontrado: Story = { render: () => <V2NotFound /> };
export const Versao2CatalogoVazio: Story = { render: () => <V2EmptyCatalog /> };
