import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { FreeTokens } from "./free-tokens";

const meta = {
  title: "Chat/FreeTokens",
  component: FreeTokens,
  parameters: { layout: "centered" },
  args: { limit: 5, left: 5 },
} satisfies Meta<typeof FreeTokens>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Phase G3 "Fichas na mesa": one round token per free question of the day. */
export const Cinco: Story = {};
export const Tres: Story = { args: { left: 3 } };
export const Uma: Story = { args: { left: 1 } };
export const Zero: Story = { args: { left: 0 } };
/** An invite gives 15: one token and the number beside it. */
export const Convite: Story = { args: { limit: 15, left: 12 } };
export const CincoEmIngles: Story = { parameters: { locale: "en" } };
export const UmaEmIngles: Story = { args: { left: 1 }, parameters: { locale: "en" } };
