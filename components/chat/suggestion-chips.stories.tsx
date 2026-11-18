import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { DEFAULT_SUGGESTIONS, SuggestionChips } from "./suggestion-chips";

const meta = {
  title: "Chat/SuggestionChips",
  component: SuggestionChips,
  args: { suggestions: DEFAULT_SUGGESTIONS, onPick: fn() },
} satisfies Meta<typeof SuggestionChips>;
export default meta;

export const Padrao: StoryObj<typeof meta> = {};
