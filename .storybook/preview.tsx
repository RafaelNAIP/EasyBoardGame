import type { Preview } from "@storybook/nextjs-vite";
import { NextIntlClientProvider } from "next-intl";
import ptBR from "../messages/pt-BR.json";
import en from "../messages/en.json";
import "../app/globals.css";

const MESSAGES = { "pt-BR": ptBR, en } as const;
type StoryLocale = keyof typeof MESSAGES;

/**
 * Dark theme only: stories render on the same background as the app.
 * Language (Phase L): pt-BR by default; a story renders in English with
 * `parameters: { locale: "en" }`, or pick it in the toolbar.
 */
const preview: Preview = {
  parameters: {
    layout: "padded",
    // App Router mocks (next/navigation), as in the real app; a story may set navigation.pathname.
    nextjs: { appDirectory: true },
    backgrounds: { disable: true },
    viewport: {
      options: {
        celular: { name: "Celular", styles: { width: "375px", height: "740px" } },
        tablet: { name: "Tablet", styles: { width: "768px", height: "1024px" } },
        desktop: { name: "Desktop", styles: { width: "1280px", height: "800px" } },
      },
    },
  },
  globalTypes: {
    locale: {
      description: "Site language",
      toolbar: {
        icon: "globe",
        items: [
          { value: "pt-BR", title: "Português" },
          { value: "en", title: "English" },
        ],
      },
    },
  },
  decorators: [
    (Story, context) => {
      const locale: StoryLocale = context.parameters.locale ?? context.globals.locale ?? "pt-BR";
      return (
        <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]} timeZone="America/Sao_Paulo">
          <div lang={locale} className="dark bg-background text-foreground font-sans min-h-full p-4">
            <Story />
          </div>
        </NextIntlClientProvider>
      );
    },
  ],
};

export default preview;
