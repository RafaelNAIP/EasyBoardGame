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

/** Right-hand space reserved for the user's account (login comes later, see PLANO). */
export const ComAcoes: StoryObj<typeof meta> = {
  args: {
    actions: (
      <Button variant="outline" size="sm">
        Entrar
      </Button>
    ),
  },
};

/** English version of the site (/en/...). */
export const EmIngles: StoryObj<typeof meta> = { parameters: { locale: "en" } };

/** On the tutorial page: the language switch keeps the user on the same page. */
export const NoTutorial: StoryObj<typeof meta> = {
  parameters: { nextjs: { appDirectory: true, navigation: { pathname: "/pt-BR/tutorial" } } },
};
