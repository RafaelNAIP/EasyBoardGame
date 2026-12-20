import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { InviteNotice } from "./invite-notice";

const meta = {
  title: "Catálogo/InviteNotice",
  component: InviteNotice,
  parameters: { layout: "padded" },
} satisfies Meta<typeof InviteNotice>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Shown above the catalog when /convite/<code> failed. It never says why. */
export const Padrao: Story = {};
export const EmIngles: Story = { parameters: { locale: "en" } };
