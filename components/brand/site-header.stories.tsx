import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { Button } from "@/components/ui/button";
import { SiteHeader } from "./site-header";

const meta = {
  title: "Marca/SiteHeader",
  component: SiteHeader,
  parameters: { layout: "fullscreen" },
} satisfies Meta<typeof SiteHeader>;
export default meta;

export const Default: StoryObj<typeof meta> = {};

/** Espaço à direita reservado para a conta do usuário (login vem depois, ver PLANO). */
export const ComAcoes: StoryObj<typeof meta> = {
  args: {
    actions: (
      <Button variant="outline" size="sm">
        Entrar
      </Button>
    ),
  },
};
