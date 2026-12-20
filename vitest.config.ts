import path from "node:path";
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";
import { storybookNextJsPlugin } from "@storybook/nextjs-vite/vite-plugin";

const shared = {
  plugins: [tsconfigPaths()],
  resolve: {
    // "server-only" throws outside Next's server bundle; in the tests we use the
    // empty file the package itself exposes for the "react-server" condition.
    alias: { "server-only": path.resolve(__dirname, "node_modules/server-only/empty.js") },
  },
  // tsconfig uses jsx: "preserve" (Next); in the tests esbuild transforms the JSX.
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
          // next-intl imports "next/server" without an extension, which only Vite resolves.
          server: { deps: { inline: [/next-intl/] } },
          include: [
            "tests/lib/**/*.test.ts",
            // Root files (middleware.ts, next.config.ts).
            "tests/*.test.ts",
            // Pure logic of components (no DOM): runs in node; the *.test.tsx ones run in jsdom below.
            "tests/components/**/*.test.ts",
            "tests/ui/**/*.test.ts",
            "tests/evals/**/*.test.ts",
            "tests/manuais/**/*.test.ts",
            "tests/scripts/**/*.test.ts",
          ],
        },
      },
      {
        ...shared,
        // Same Next environment Storybook uses (next/image, next/link, next/font…).
        plugins: [...shared.plugins, storybookNextJsPlugin()],
        test: {
          name: "components",
          environment: "jsdom",
          include: ["tests/components/**/*.test.tsx"],
          setupFiles: ["tests/setup/components.ts"],
          css: false,
          // The Next plugin redirects "react" to the React bundled in Next, with paths only
          // Vite resolves. That's why packages that import React go through Vite (not Node).
          // New UI package that imports React? Add it here.
          server: {
            deps: {
              inline: [/vite-plugin-storybook-nextjs/, /@storybook\//, /react-markdown/, /@radix-ui\//, /lucide-react/, /next-intl/, /use-intl/, /@ai-sdk\//, /swr/, /[\\/]node_modules[\\/]ai[\\/]/, /@opentelemetry/],
            },
          },
        },
      },
    ],
  },
});
