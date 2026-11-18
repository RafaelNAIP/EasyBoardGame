import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { setProjectAnnotations } from "@storybook/nextjs-vite";
import * as nextAnnotations from "@storybook/nextjs-vite/preview";
import * as preview from "../../.storybook/preview";

// As stories rodam nos testes com os mesmos decorators/parâmetros do Storybook
// (incluindo os mocks de router do framework Next).
const annotations = setProjectAnnotations([nextAnnotations, preview]);
beforeAll(annotations.beforeAll);

afterEach(() => {
  cleanup();
});
