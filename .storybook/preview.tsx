import type { Preview } from "@storybook/nextjs-vite";
import "../app/globals.css";

/** Tema só escuro: as stories rodam sobre o mesmo fundo do app. */
const preview: Preview = {
  parameters: {
    layout: "padded",
    backgrounds: { disable: true },
    viewport: {
      options: {
        celular: { name: "Celular", styles: { width: "375px", height: "740px" } },
        tablet: { name: "Tablet", styles: { width: "768px", height: "1024px" } },
        desktop: { name: "Desktop", styles: { width: "1280px", height: "800px" } },
      },
    },
  },
  decorators: [
    (Story) => (
      <div className="dark bg-background text-foreground font-sans min-h-full p-4">
        <Story />
      </div>
    ),
  ],
};

export default preview;
