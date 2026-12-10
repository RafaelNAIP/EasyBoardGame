import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { SuggestionChips } from "./suggestion-chips";

// Same as the chat's pt-BR suggestions (messages/pt-BR.json, chat.suggestions).
const SUGESTOES = ["Me ensina a jogar do zero", "Como funciona um turno?", "Como se vence?"];

const meta = {
  title: "Chat/SuggestionChips",
  component: SuggestionChips,
  args: { suggestions: SUGESTOES, onPick: fn() },
} satisfies Meta<typeof SuggestionChips>;
export default meta;

export const Padrao: StoryObj<typeof meta> = {};

// V3 "Fichas de regra": the empty chat lists the suggestions one per row.
export const EmLista: StoryObj<typeof meta> = { args: { layout: "list" } };
