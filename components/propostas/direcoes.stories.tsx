import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import type { CSSProperties, ReactNode } from "react";
import {
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Bot,
  Clock,
  Dice5,
  Dices,
  KeyRound,
  Shield,
  Sparkles,
  Swords,
  ThumbsDown,
  ThumbsUp,
  Users,
} from "lucide-react";
import "./direcoes.css";

/**
 * Phase V · V1: three visual directions for the user to compare (catalog and chat on a phone).
 * Proposal mockups only: not the app's components, not wired to anything. Deleted after the choice.
 */

type Dir = "a" | "b" | "c";

const DIRS: Record<Dir, { name: string; note: string }> = {
  a: {
    name: "A · Compêndio de regras",
    note: "O site como um livro de regras bem editado: serifa nos títulos, § como marca, detalhes dourados.",
  },
  b: {
    name: "B · Mesa de jogo",
    note: "Aconchegante e tátil: feltro e madeira, cores de meeple, formas redondas e sombras de peça.",
  },
  c: {
    name: "C · Arcade colorido",
    note: "Vibrante: cor forte por jogo, fonte pesada, bordas brancas e sombras deslocadas.",
  },
};

const GAMES = [
  {
    name: "6: Siege — The Board Game",
    desc: "Atacantes contra Defensores em cenários destrutíveis, baseado em Rainbow Six Siege.",
    players: "2–4",
    time: "60 min",
    icon: Swords,
    colors: { a: "#5a2730", b: "#c0503f", c: "#ff4d8d" },
  },
  {
    name: "Jogo de Exemplo",
    desc: "Manual fictício para desenvolvimento e evals.",
    players: "2–4",
    time: "30 min",
    icon: Shield,
    colors: { a: "#23403a", b: "#3f7d5a", c: "#3ee0a8" },
  },
] as const;

/** "Generated cover": the game's color and icon, no third-party art. */
function Cover({ dir, game }: { dir: Dir; game: (typeof GAMES)[number] }) {
  const Icon = game.icon;
  const color = game.colors[dir];
  if (dir === "a") {
    return (
      <div
        className="d-cover"
        style={{
          background: `radial-gradient(circle at 50% 120%, ${color}, #13151b 75%), repeating-linear-gradient(45deg, rgba(212,173,95,.06) 0 2px, transparent 2px 12px)`,
        }}
      >
        <div className="d-emblem">
          <Icon size={30} strokeWidth={1.5} />
        </div>
      </div>
    );
  }
  if (dir === "b") {
    return (
      <div className="d-cover" style={{ background: `linear-gradient(135deg, ${color}, #2b1f17)` }}>
        <Dices className="d-dice" size={30} style={{ position: "absolute", left: 18, top: 16, color: "#f7eedd", opacity: 0.5 }} />
        <Dice5 className="d-dice" size={22} style={{ position: "absolute", right: 24, bottom: 16, color: "#f7eedd", opacity: 0.4 }} />
        <Icon size={46} strokeWidth={2.2} color="#f7eedd" />
      </div>
    );
  }
  return (
    <div
      className="d-cover"
      style={{
        background: `repeating-linear-gradient(-45deg, ${color} 0 14px, color-mix(in srgb, ${color} 80%, #000) 14px 28px)`,
      }}
    >
      <Icon size={54} strokeWidth={2.5} color="#0e0c1d" />
    </div>
  );
}

function Catalog({ dir }: { dir: Dir }) {
  return (
    <div className={`dir dir-${dir}`}>
      <header className="d-header">
        <span className="d-brand">
          {dir === "a" ? <BookOpen size={20} /> : dir === "b" ? <Dices size={22} /> : <Sparkles size={22} />}
          EasyBoardGame
        </span>
        <nav className="d-nav">
          <span>Adicionar</span>
          <span>EN</span>
        </nav>
      </header>
      <section className="d-hero">
        <h1>
          Qual jogo está <em>na mesa</em>?
        </h1>
        <p>Pergunte qualquer regra. A resposta sai do manual oficial, com a seção e a página.</p>
        {dir === "b" && (
          <div className="d-meeples" aria-hidden>
            {["#f2a541", "#e0634f", "#5aa2d6", "#7cc576"].map((c) => (
              <span key={c} style={{ background: c }} />
            ))}
          </div>
        )}
      </section>
      <div className="d-section">
        <h2>Jogos</h2>
        {dir !== "a" && <span>2 no catálogo</span>}
      </div>
      <div className="d-cards">
        {GAMES.map((g) => (
          <article key={g.name} className="d-card" style={{ "--d-c": g.colors.c } as CSSProperties}>
            <Cover dir={dir} game={g} />
            <div className="d-body">
              <h3>{g.name}</h3>
              <p>{g.desc}</p>
              <div className="d-meta">
                <span className="d-pill">
                  <Users size={13} /> {g.players} jogadores
                </span>
                <span className="d-pill">
                  <Clock size={13} /> {g.time}
                </span>
                <span className="d-pill">
                  <BookOpen size={13} /> pt-BR
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function Chat({ dir }: { dir: Dir }) {
  return (
    <div className={`dir dir-${dir}`}>
      <header className="d-chat-head">
        <ArrowLeft size={20} />
        <div className="t">
          <h1>Jogo de Exemplo</h1>
          <small>Manual · 1ª edição</small>
        </div>
        <KeyRound size={18} />
      </header>
      <div className="d-msgs">
        <div className="d-user">Quantas moedas cada jogador recebe no começo?</div>
        <div className="d-bot">
          <div className="d-avatar" aria-hidden>
            {dir === "a" ? "§" : dir === "b" ? <Dices size={19} /> : <Bot size={19} />}
          </div>
          <div className="d-answer">
            Cada jogador recebe <b>5 cartas</b> e <b>3 moedas</b> na preparação. O jogador mais novo começa.
            <span className="d-cite">
              <BookOpen size={11} /> §2 · p. 2
            </span>
            <div className="d-actions">
              <ThumbsUp size={15} />
              <ThumbsDown size={15} />
            </div>
          </div>
        </div>
      </div>
      <div className="d-suggest">
        <span className="d-chip">Como funciona um turno?</span>
        <span className="d-chip">Como se vence?</span>
      </div>
      <div className="d-input">
        <div className="f">Pergunte uma regra…</div>
        <div className="s">
          <ArrowUp size={20} />
        </div>
      </div>
    </div>
  );
}

function SideBySide({ render }: { render: (dir: Dir) => ReactNode }) {
  return (
    <div className="d-row">
      {(Object.keys(DIRS) as Dir[]).map((dir) => (
        <div key={dir} className="d-col">
          <div className="d-label">
            {DIRS[dir].name}
            <small>{DIRS[dir].note}</small>
          </div>
          {render(dir)}
        </div>
      ))}
    </div>
  );
}

const meta = {
  title: "Propostas/V1 · Direções",
  id: "propostas-v1-direcoes",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const CatalogoLadoALado: Story = { render: () => <SideBySide render={(d) => <Catalog dir={d} />} /> };
export const ChatLadoALado: Story = { render: () => <SideBySide render={(d) => <Chat dir={d} />} /> };
export const ACompendioCatalogo: Story = { render: () => <Catalog dir="a" /> };
export const ACompendioChat: Story = { render: () => <Chat dir="a" /> };
export const BMesaCatalogo: Story = { render: () => <Catalog dir="b" /> };
export const BMesaChat: Story = { render: () => <Chat dir="b" /> };
export const CArcadeCatalogo: Story = { render: () => <Catalog dir="c" /> };
export const CArcadeChat: Story = { render: () => <Chat dir="c" /> };
