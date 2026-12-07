import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PrivacyView } from "./privacy-view";

const meta = {
  title: "Telas/PrivacyView",
  component: PrivacyView,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof PrivacyView>;
export default meta;
type Story = StoryObj<typeof meta>;

/** Phase M: what leaves the browser and where it goes. */
export const Padrao: Story = {};
export const EmIngles: Story = { parameters: { locale: "en" } };
