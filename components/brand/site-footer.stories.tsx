import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { SiteFooter } from "./site-footer";

const meta = {
  title: "Marca/SiteFooter",
  component: SiteFooter,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SiteFooter>;
export default meta;
type Story = StoryObj<typeof meta>;

/** No donation link configured yet: only the repository. */
export const SemDoacao: Story = {};

export const ComDoacao: Story = {
  // Fictitious address, only for the story.
  args: { donateUrl: "https://exemplo.org/apoie" },
};

/** English version of the site, with the donation link. */
export const EmIngles: Story = { ...ComDoacao, parameters: { locale: "en" } };
