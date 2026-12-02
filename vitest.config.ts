import path from "node:path";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import { storybookNextJsPlugin } from "@storybook/nextjs-vite/vite-plugin";

const shared = {
  plugins: [tsconfigPaths()],
  resolve: {
    // "server-only" lança fora do bundle de servidor do Next; nos testes usamos o
    // arquivo vazio que o próprio pacote expõe para a condição "react-server".
    alias: { "server-only": path.resolve(__dirname, "node_modules/server-only/empty.js") },
  },
  // tsconfig usa jsx: "preserve" (Next); nos testes o esbuild transforma o JSX.
  esbuild: { jsx: "automatic" as const },
};

export default defineConfig({
  test: {
    projects: [
      {
        ...shared,
        test: {
          name: "unit",
          environment: "node",
          include: [
            "tests/lib/**/*.test.ts",
            "tests/ui/**/*.test.ts",
            "tests/evals/**/*.test.ts",
            "tests/manuais/**/*.test.ts",
          ],
        },
      },
      {
        ...shared,
        // Mesmo ambiente Next que o Storybook usa (next/image, next/link, next/font…).
        plugins: [...shared.plugins, storybookNextJsPlugin()],
        test: {
          name: "components",
          environment: "jsdom",
          include: ["tests/components/**/*.test.tsx"],
          setupFiles: ["tests/setup/components.ts"],
          css: false,
          // O plugin Next redireciona "react" para o React embutido no Next, com caminhos que só o
          // Vite resolve. Por isso os pacotes que importam React passam pelo Vite (não pelo Node).
          // Pacote novo de UI que importe React? Adicione aqui.
          server: {
            deps: {
              inline: [/vite-plugin-storybook-nextjs/, /@storybook\//, /react-markdown/, /@radix-ui\//, /lucide-react/],
            },
          },
        },
      },
    ],
  },
});
