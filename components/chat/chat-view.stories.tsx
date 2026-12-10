import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { FRIENDLY_ERRORS, FRIENDLY_ERRORS_BY_LOCALE } from "@/lib/llm/friendly-errors";
import { ChatView, type ChatViewMessage } from "./chat-view";

const CONVERSA: ChatViewMessage[] = [
  { id: "u1", role: "user", text: "posso comprar duas cartas no mesmo turno?" },
  {
    id: "a1",
    role: "assistant",
    text:
      "**Sim.** A ação **Comprar** consiste em comprar 2 cartas do baralho (Fonte: 3. Turno, 3.1 Comprar, p. 3).\n\n" +
      "**Restrições:**\n" +
      "- Você faz **exatamente uma ação** por turno (Fonte: 3. Turno, p. 3).\n" +
      "- Se escolher Comprar, **não pode jogar uma carta** no mesmo turno (Fonte: 3. Turno, p. 3).",
  },
];

const meta = {
  title: "Telas/ChatView",
  component: ChatView,
  parameters: { layout: "fullscreen" },
  args: {
    game: { name: "Jogo de Exemplo", manualVersion: "1ª edição (fictício)" },
    messages: [],
    status: "ready",
    input: "",
    onInputChange: fn(),
    onSubmit: fn(),
    onStop: fn(),
    onPick: fn(),
    onRetry: fn(),
    keySettings: {
      // Fictitious key, only for the stories.
      savedKey: "sk-ant-api03-exemplo-fict1cio-0000-wxyz",
      model: "claude-haiku-5-5",
      onSaveKey: fn(),
      onForgetKey: fn(),
      onModelChange: fn(),
    },
  },
} satisfies Meta<typeof ChatView>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Vazio: Story = {};
export const SemChave: Story = {
  args: { keySettings: { ...meta.args.keySettings, savedKey: null } },
};
export const Conversa: Story = { args: { messages: CONVERSA } };
export const Consultando: Story = {
  args: { messages: [CONVERSA[0]!], status: "submitted" },
};
export const Respondendo: Story = {
  args: {
    messages: [CONVERSA[0]!, { id: "a1", role: "assistant", text: "**Sim.** A ação **Comprar**" }],
    status: "streaming",
  },
};
export const Erro: Story = {
  args: { messages: [CONVERSA[0]!], status: "error", errorMessage: FRIENDLY_ERRORS.overloaded },
};

/** V3: a key error offers to open the key panel right from the notice. */
export const ErroDaChave: Story = {
  args: {
    messages: [CONVERSA[0]!],
    status: "error",
    errorMessage: FRIENDLY_ERRORS.keyRejected,
    errorKind: "keyRejected",
  },
};
export const ErroDaChaveEmIngles: Story = {
  args: { ...ErroDaChave.args, errorMessage: FRIENDLY_ERRORS_BY_LOCALE.en.keyRejected },
  parameters: { locale: "en" },
};

/** Phase M: 👍/👎 on finished answers; "a1" already rated as helpful. */
export const ConversaComAvaliacao: Story = {
  args: { messages: CONVERSA, feedback: { a1: "up" }, onFeedback: fn() },
};
export const RespondendoComAvaliacao: Story = {
  args: { ...Respondendo.args, feedback: {}, onFeedback: fn() },
};

/** English version of the site: empty chat (the game name stays as in the catalog). */
export const VazioEmIngles: Story = { parameters: { locale: "en" } };
export const ConsultandoEmIngles: Story = { ...Consultando, parameters: { locale: "en" } };
export const ConversaEmIngles: Story = { ...Conversa, parameters: { locale: "en" } };

/** F11: publisher credit and the manual's license, always visible under the question field. */
export const CreditoLicencaLivre: Story = {
  args: { game: { ...meta.args.game, publisher: "Editora Fictícia", license: "CC-BY-4.0" } },
};
export const CreditoComAutorizacao: Story = {
  args: { game: { ...meta.args.game, publisher: "Editora Fictícia", license: "autorizacao" } },
};
export const CreditoSemLicenca: Story = {
  args: { game: { ...meta.args.game, publisher: "Mythic Games / Ubisoft", license: "local" } },
};
export const CreditoEmIngles: Story = { ...CreditoSemLicenca, parameters: { locale: "en" } };
export const CreditoConversa: Story = {
  args: { messages: CONVERSA, game: { ...meta.args.game, publisher: "Editora Fictícia", license: "CC0-1.0" } },
};

// V3 "Fichas de regra": two exchanges, and the game's cover colors in the header.
export const DuasPerguntas: Story = {
  args: {
    messages: [
      ...CONVERSA,
      { id: "u2", role: "user", text: "e se o baralho acabar?" },
      { id: "a2", role: "assistant", text: "Embaralhe o descarte para formar um novo baralho (Fonte: 3. Turno, p. 3)." },
    ],
  },
};
export const ComCapa: Story = {
  args: {
    game: { name: "Jogo de Exemplo", manualVersion: "1ª edição (fictício)", coverColors: ["#3f7d5a", "#f2a541"] },
    messages: CONVERSA,
  },
};

/** V5: a game with its own colors (a green table); the chat takes them, the components don't change. */
export const ComTemaDoJogo: Story = {
  args: {
    messages: CONVERSA,
    game: {
      ...meta.args.game,
      theme: { background: "#0f2a1d", card: "#1a3d2b", "card-foreground": "#f7eedd", popover: "#1a3d2b", muted: "#16382a" },
    },
  },
};
