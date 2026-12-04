import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { fn } from "storybook/test";
import { KeySettings } from "./key-settings";

const meta = {
  title: "Configurações/KeySettings",
  component: KeySettings,
  args: {
    savedKey: null,
    model: "claude-haiku-5-5",
    onSaveKey: fn(),
    onForgetKey: fn(),
    onModelChange: fn(),
  },
} satisfies Meta<typeof KeySettings>;
export default meta;
type Story = StoryObj<typeof meta>;

export const SemChave: Story = {};

export const ComChave: Story = {
  // Fictitious key, only for the story.
  args: { savedKey: "sk-ant-api03-exemplo-fict1cio-0000-wxyz", model: "claude-sonnet-5-5" },
};

export const ModeloPersonalizado: Story = {
  args: { savedKey: "sk-ant-api03-exemplo-fict1cio-0000-wxyz", model: "claude-opus-4-8" },
};

/** English version of the site. */
export const SemChaveEmIngles: Story = { parameters: { locale: "en" } };

/** Phase P: the provider comes from the model name (gemini-… Google, gpt-… OpenAI). */
export const ComGemini: Story = { args: { model: "gemini-3.8-flash" } };
export const ComOpenAI: Story = { args: { model: "gpt-6.1-terra" } };
export const GeminiPersonalizado: Story = { args: { model: "gemini-2.5-pro" } };
export const ComGeminiEmIngles: Story = { ...ComGemini, parameters: { locale: "en" } };
export const ComOpenAIEmIngles: Story = { ...ComOpenAI, parameters: { locale: "en" } };
