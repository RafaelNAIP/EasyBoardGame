import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { PageLoading } from "./page-loading";

const meta = {
  title: "Feedback/PageLoading",
  component: PageLoading,
  parameters: { layout: "fullscreen" },
  args: { kind: "catalog" },
} satisfies Meta<typeof PageLoading>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Catalogo: Story = {};
export const Jogo: Story = { args: { kind: "game" } };
export const CatalogoEmIngles: Story = { parameters: { locale: "en" } };
export const JogoEmIngles: Story = { args: { kind: "game" }, parameters: { locale: "en" } };
