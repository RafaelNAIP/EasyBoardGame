import "@testing-library/jest-dom/vitest";
import { afterEach, beforeAll } from "vitest";
import { cleanup } from "@testing-library/react";
import { setProjectAnnotations } from "@storybook/nextjs-vite";
import * as nextAnnotations from "@storybook/nextjs-vite/preview";
import * as preview from "../../.storybook/preview";

// Stories run in the tests with the same decorators/parameters as Storybook
// (including the Next framework's router mocks).
const annotations = setProjectAnnotations([nextAnnotations, preview]);
beforeAll(annotations.beforeAll);

afterEach(() => {
  cleanup();
});
