import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { CopyButton } from "./copy-button";

const meta = {
  title: "UI/CopyButton",
  component: CopyButton,
  args: { text: "Texto que vai para a área de transferência", label: "Copiar prompt" },
} satisfies Meta<typeof CopyButton>;
export default meta;

export const Padrao: StoryObj<typeof meta> = {};

export const RotuloPadrao: StoryObj<typeof meta> = { args: { label: undefined } };

/** English version, with the default label. */
export const EmIngles: StoryObj<typeof meta> = { args: { label: undefined }, parameters: { locale: "en" } };
