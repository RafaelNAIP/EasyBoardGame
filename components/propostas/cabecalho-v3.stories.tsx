import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { Dices, Globe, Menu, Plus, X } from "lucide-react";

/**
 * Phase V · V3, screen 5 (site header): two versions for the user to compare, on the phone
 * (signed out, signed in, and the drawer open for version 1) and on the computer. Today the
 * phone cuts "Entrar" off when the login is on; both versions fit in 390px. Proposal mockups
 * only, texts typed here; the chosen one becomes the real SiteHeader (tests first). Deleted when
 * Phase V ends.
 */

const GAMES = [
  { name: "Jogo de Exemplo", colors: ["#3f7d5a", "#f2a541"] },
  { name: "Outro Exemplo", colors: ["#5aa2d6", "#2b1f17"] },
];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2 font-extrabold tracking-tight">
      <Dices aria-hidden className="size-6 shrink-0 text-primary" />
      <span className={compact ? "text-base" : "text-lg"}>
        Easy<span className="text-primary">BoardGame</span>
      </span>
    </span>
  );
}

function SignIn() {
  return (
    <span className="flex min-h-9 items-center rounded-xl bg-primary px-3 text-sm font-bold text-primary-foreground shadow-piece">
      Entrar
    </span>
  );
}

function Avatar() {
  return (
    <span className="flex size-9 items-center justify-center rounded-full bg-secondary font-extrabold text-secondary-foreground">
      R
    </span>
  );
}

function IconButton({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <span className="flex min-w-11 h-11 items-center justify-center gap-1 rounded-xl text-foreground">
      {children}
      {label && <span className="text-xs font-bold">{label}</span>}
    </span>
  );
}

/** The catalog under the header, so the header is seen in place. */
function Page({ header, drawer }: { header: ReactNode; drawer?: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col text-foreground">
      {header}
      {drawer}
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-6 md:px-6">
        <h1 className="text-2xl font-extrabold md:text-3xl">Qual jogo está na mesa?</h1>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
          {GAMES.map((g) => (
            <div
              key={g.name}
              style={{ backgroundImage: `linear-gradient(135deg, ${g.colors.join(", ")})` }}
              className="relative flex aspect-[4/5] items-end overflow-hidden rounded-xl p-3 md:aspect-[4/3]"
            >
              <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-background/90 via-background/50 to-transparent" />
              <strong className="relative font-extrabold">{g.name}</strong>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}

function Bar({ children }: { children: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 border-b border-border/60 bg-background/90 backdrop-blur">
      <div className="flex h-14 items-center gap-2 px-4 md:px-6">{children}</div>
    </header>
  );
}

/** Desktop: both versions keep everything in the bar, with full labels. */
function DesktopNav({ signedIn }: { signedIn: boolean }) {
  return (
    <nav className="ml-auto flex items-center gap-4 text-sm font-bold">
      <span className="text-muted-foreground">Adicionar um jogo</span>
      <span className="flex items-center gap-1 text-muted-foreground">
        <Globe aria-hidden className="size-4" />
        English
      </span>
      {signedIn ? <Avatar /> : <SignIn />}
    </nav>
  );
}

/* ---------- Versão 1 · Gaveta ---------- */

function V1Phone({ signedIn = false, open = false }: { signedIn?: boolean; open?: boolean }) {
  return (
    <Page
      header={
        <Bar>
          <Brand />
          <div className="ml-auto flex items-center gap-1">
            {signedIn ? <Avatar /> : <SignIn />}
            <IconButton>{open ? <X aria-hidden className="size-6" /> : <Menu aria-hidden className="size-6" />}</IconButton>
          </div>
        </Bar>
      }
      drawer={
        open && (
          <div className="absolute inset-x-0 top-14 z-20 border-b border-border/60 bg-card px-4 pt-2 pb-4 text-card-foreground shadow-piece">
            <span className="flex min-h-12 items-center gap-3 border-b border-border/40 font-bold">
              <Plus aria-hidden className="size-5 text-accent" />
              Adicionar um jogo
            </span>
            <div className="flex min-h-12 items-center gap-3 font-bold">
              <Globe aria-hidden className="size-5 text-accent" />
              Idioma
              <span className="ml-auto grid grid-cols-2 rounded-xl bg-muted p-1 text-sm">
                <span className="rounded-lg bg-primary px-3 py-1.5 text-primary-foreground">Português</span>
                <span className="px-3 py-1.5 text-muted-foreground">English</span>
              </span>
            </div>
          </div>
        )
      }
    />
  );
}

function V1Desktop() {
  return (
    <Page
      header={
        <Bar>
          <Brand />
          <DesktopNav signedIn={false} />
        </Bar>
      }
    />
  );
}

/* ---------- Versão 2 · Tudo à vista ---------- */

function V2Phone({ signedIn = false }: { signedIn?: boolean }) {
  return (
    <Page
      header={
        <Bar>
          <Brand compact />
          <div className="ml-auto flex items-center gap-1">
            <IconButton>
              <Plus aria-hidden className="size-5" />
            </IconButton>
            <IconButton label="EN">
              <Globe aria-hidden className="size-4" />
            </IconButton>
            {signedIn ? <Avatar /> : <SignIn />}
          </div>
        </Bar>
      }
    />
  );
}

function V2Desktop() {
  return (
    <Page
      header={
        <Bar>
          <Brand />
          <DesktopNav signedIn={false} />
        </Bar>
      }
    />
  );
}

/* ---------- Side by side (phones, real 390px viewports) ---------- */

function Phone({ title, story }: { title: string; story: string }) {
  return (
    <figure className="flex w-[398px] shrink-0 flex-col gap-2">
      <figcaption className="px-1 text-sm font-bold">{title}</figcaption>
      <iframe
        title={title}
        src={`iframe.html?id=propostas-v3-·-cabeçalho--${story}&viewMode=story`}
        className="h-[420px] w-[398px] rounded-[2rem] border-4 border-border bg-background"
      />
    </figure>
  );
}

function LadoALado() {
  return (
    <div className="flex flex-col gap-8 p-6 text-foreground">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 1 · Gaveta</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          No celular ficam só a marca, &ldquo;Entrar&rdquo; (ou a inicial) e o menu. &ldquo;Adicionar um
          jogo&rdquo; e o idioma vão para uma gaveta que desce do cabeçalho, com rótulos inteiros. No
          computador, tudo na barra.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Sem login" story="versao-1-celular" />
          <Phone title="Gaveta aberta" story="versao-1-gaveta" />
          <Phone title="Com login" story="versao-1-com-login" />
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 2 · Tudo à vista</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Nada escondido: no celular, &ldquo;Adicionar um jogo&rdquo; vira um &ldquo;+&rdquo; e o idioma um
          globo com &ldquo;EN&rdquo;, ao lado de &ldquo;Entrar&rdquo;. Um toque a menos, mas os botões dependem
          dos ícones. No computador, tudo na barra.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Sem login" story="versao-2-celular" />
          <Phone title="Com login" story="versao-2-com-login" />
        </div>
      </section>
    </div>
  );
}

const meta = {
  title: "Propostas/V3 · Cabeçalho",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CelularLadoALado: Story = { render: () => <LadoALado /> };
export const Versao1Celular: Story = { render: () => <V1Phone /> };
export const Versao1Gaveta: Story = { render: () => <V1Phone open /> };
export const Versao1ComLogin: Story = { render: () => <V1Phone signedIn /> };
export const Versao1Computador: Story = { render: () => <V1Desktop /> };
export const Versao2Celular: Story = { render: () => <V2Phone /> };
export const Versao2ComLogin: Story = { render: () => <V2Phone signedIn /> };
export const Versao2Computador: Story = { render: () => <V2Desktop /> };
