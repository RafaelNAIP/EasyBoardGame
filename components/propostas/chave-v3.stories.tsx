import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { ReactNode } from "react";
import { ArrowLeft, Check, ChevronDown, ExternalLink, KeyRound, Lock } from "lucide-react";

/**
 * Phase V · V3, screen 3 (key and model panel): two versions for the user to compare, each with
 * no key (first visit, inside the empty chat) and with a saved key (opened from the header).
 * Proposal mockups only, texts typed here; the chosen one becomes the real KeySettings (tests
 * first). Deleted when Phase V ends.
 */

const PROVIDERS = [
  { id: "anthropic", name: "Anthropic", product: "Claude" },
  { id: "google", name: "Google", product: "Gemini" },
  { id: "openai", name: "OpenAI", product: "GPT" },
] as const;

const MODELS = [
  { name: "Haiku 5.5", cost: "~US$ 0,001", note: "padrão" },
  { name: "Sonnet 5.5", cost: "~US$ 0,01" },
  { name: "Opus 5.5", cost: "~US$ 0,02" },
];

const EXPLANATION =
  "A chave fica salva só neste navegador. Ela vai junto de cada pergunta para o nosso servidor, que a repassa à Anthropic e não guarda. As perguntas são cobradas na sua conta da Anthropic.";

const cover = { backgroundImage: "linear-gradient(135deg, #3f7d5a, #f2a541)" };

/** The V3 chat header (rule cards version), so the panel is seen in place. */
function Header() {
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

function Screen({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col text-foreground">
      <Header />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-4">{children}</main>
    </div>
  );
}

function Field({ placeholder }: { placeholder: string }) {
  return (
    <span className="flex min-h-11 flex-1 items-center rounded-xl border border-primary/70 bg-muted px-4 text-muted-foreground">
      {placeholder}
    </span>
  );
}

function SaveButton() {
  return (
    <span className="flex min-h-11 items-center rounded-xl bg-primary px-4 font-bold text-primary-foreground shadow-piece">
      Salvar
    </span>
  );
}

function SavedKey() {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/60 px-4 py-3">
      <Check aria-hidden className="size-5 shrink-0 text-accent" />
      <div className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">Chave salva</span>
        <span className="block truncate font-mono text-sm">sk-ant-…wxyz</span>
      </div>
      <span className="text-sm font-bold text-primary underline underline-offset-4">Esquecer</span>
    </div>
  );
}

/* ---------- Versão 1 · Três passos ---------- */

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary font-extrabold text-primary-foreground shadow-piece">
        {n}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3 pt-1">
        <h3 className="font-extrabold">{title}</h3>
        {children}
      </div>
    </section>
  );
}

function Versao1({ saved }: { saved: boolean }) {
  return (
    <Screen>
      {!saved && (
        <div className="rounded-2xl bg-card p-5 text-card-foreground shadow-piece">
          <h2 className="text-lg font-extrabold">Pergunte qualquer regra de Jogo de Exemplo</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Para começar, use a sua chave de um provedor de IA. Leva um minuto.
          </p>
        </div>
      )}
      <div className="flex flex-col gap-5 rounded-2xl bg-card p-5 text-card-foreground shadow-piece">
        <Step n={1} title="Escolha o provedor">
          <div className="grid grid-cols-3 gap-2">
            {PROVIDERS.map((p, i) => (
              <span
                key={p.id}
                className={`flex flex-col items-center gap-0.5 rounded-xl px-2 py-3 text-center ${
                  i === 0 ? "bg-primary text-primary-foreground shadow-piece" : "border border-border/60"
                }`}
              >
                <strong className="text-sm">{p.name}</strong>
                <span className={`text-xs ${i === 0 ? "" : "text-muted-foreground"}`}>{p.product}</span>
              </span>
            ))}
          </div>
        </Step>
        <Step n={2} title="Cole a sua chave">
          {saved ? (
            <SavedKey />
          ) : (
            <>
              <div className="flex gap-2">
                <Field placeholder="sk-ant-…" />
                <SaveButton />
              </div>
              <span className="flex items-center gap-1 text-sm font-bold text-primary underline underline-offset-4">
                Criar uma chave no Console da Anthropic
                <ExternalLink aria-hidden className="size-3.5" />
              </span>
            </>
          )}
          <span className="flex items-center justify-between rounded-xl border border-border/60 px-4 py-2 text-sm">
            Para onde vai a chave?
            <ChevronDown aria-hidden className="size-4 text-accent" />
          </span>
        </Step>
        <Step n={3} title="Escolha o modelo">
          <div className="flex flex-wrap gap-2">
            {MODELS.map((m, i) => (
              <span
                key={m.name}
                className={`flex flex-col rounded-xl px-3 py-2 ${
                  i === 0 ? "bg-secondary text-secondary-foreground" : "border border-border/60"
                }`}
              >
                <strong className="text-sm">{m.name}</strong>
                <span className={`text-xs ${i === 0 ? "" : "text-muted-foreground"}`}>{m.cost}/pergunta</span>
              </span>
            ))}
            <span className="flex items-center rounded-xl border border-dashed border-border px-3 py-2 text-sm">
              Outro…
            </span>
          </div>
        </Step>
      </div>
    </Screen>
  );
}

/* ---------- Versão 2 · Ficha compacta ---------- */

function Versao2({ saved }: { saved: boolean }) {
  return (
    <Screen>
      {!saved && (
        <p className="text-sm text-muted-foreground">
          Para perguntar, use a sua chave de um provedor de IA. Você paga só o que usar, direto para ele.
        </p>
      )}
      <div className="relative flex flex-col gap-4 rounded-2xl bg-card py-5 pr-5 pl-6 text-card-foreground shadow-piece">
        {/* Same spine as the rule cards. */}
        <div className="absolute inset-y-3 left-0 w-1.5 rounded-r-full bg-primary" />
        <h2 className="text-lg font-extrabold">Chave e modelo</h2>
        <div className="grid grid-cols-3 rounded-xl bg-muted p-1">
          {PROVIDERS.map((p, i) => (
            <span
              key={p.id}
              className={`rounded-lg py-2 text-center text-sm font-bold ${
                i === 0 ? "bg-primary text-primary-foreground shadow-piece" : "text-muted-foreground"
              }`}
            >
              {p.product}
            </span>
          ))}
        </div>
        {saved ? (
          <SavedKey />
        ) : (
          <div className="flex gap-2">
            <Field placeholder="Sua chave da Anthropic (sk-ant-…)" />
            <SaveButton />
          </div>
        )}
        <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground">
          <Lock aria-hidden className="mt-0.5 size-3.5 shrink-0 text-accent" />
          <span>
            {EXPLANATION}{" "}
            <span className="font-bold text-primary underline underline-offset-4">Criar uma chave</span>
          </span>
        </p>
        <div className="flex flex-col">
          <span className="mb-1 text-sm font-bold">Modelo</span>
          {MODELS.map((m, i) => (
            <span
              key={m.name}
              className="flex items-center justify-between gap-3 border-b border-border/40 py-2.5 last:border-b-0"
            >
              <span className="flex items-center gap-2">
                <span
                  className={`size-4 rounded-full border-2 ${i === 0 ? "border-primary bg-primary" : "border-border"}`}
                />
                <span className="font-bold">{m.name}</span>
                {"note" in m && <span className="text-xs text-muted-foreground">({m.note})</span>}
              </span>
              <span className="text-sm tabular-nums text-accent">{m.cost}</span>
            </span>
          ))}
          <span className="flex items-center gap-2 py-2.5">
            <span className="size-4 rounded-full border-2 border-border" />
            <span className="font-bold">Outro</span>
          </span>
          <span className="mt-1 text-xs text-muted-foreground">Preço de uma pergunta. Uma aula &ldquo;do zero&rdquo; custa várias vezes mais.</span>
        </div>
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
        src={`iframe.html?id=propostas-v3-·-chave--${story}&viewMode=story`}
        className="h-[860px] w-[398px] rounded-[2rem] border-4 border-border bg-background"
      />
    </figure>
  );
}

function LadoALado() {
  return (
    <div className="flex flex-col gap-8 p-6 text-foreground">
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 1 · Três passos</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Passos numerados: provedor em peças grandes, a chave com o link para criar uma, e o modelo com o
          preço. A explicação de para onde vai a chave abre e fecha. Mais guiada para quem nunca usou uma
          chave.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Sem chave (primeira visita)" story="versao-1-sem-chave" />
          <Phone title="Chave salva (aberto pelo ícone)" story="versao-1-salva" />
        </div>
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-extrabold">Versão 2 · Ficha compacta</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Uma ficha só, com a lombada laranja das respostas: provedor numa barra, a chave numa linha, a
          explicação sempre à vista com um cadeado, e os modelos como tabela de preços. Ocupa menos tela.
        </p>
        <div className="flex gap-6 overflow-x-auto">
          <Phone title="Sem chave (primeira visita)" story="versao-2-sem-chave" />
          <Phone title="Chave salva (aberto pelo ícone)" story="versao-2-salva" />
        </div>
      </section>
    </div>
  );
}

const meta = {
  title: "Propostas/V3 · Chave",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CelularLadoALado: Story = { render: () => <LadoALado /> };
export const Versao1SemChave: Story = { render: () => <Versao1 saved={false} /> };
export const Versao1Salva: Story = { render: () => <Versao1 saved /> };
export const Versao2SemChave: Story = { render: () => <Versao2 saved={false} /> };
export const Versao2Salva: Story = { render: () => <Versao2 saved /> };
