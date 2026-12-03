import { render, type RenderResult } from "@testing-library/react";
import { composeStory } from "@storybook/nextjs-vite";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Each story has its own args; the helper is generic on purpose.
type AnyStory = any;
type AnyMeta = any;

/**
 * Renders a story with the same decorators/parameters as Storybook (including the Next
 * router mocks, created in `load`). Component tests test the stories themselves.
 * `args` overrides the story's args (e.g. a vi.fn() in place of the story's fn()).
 */
export async function renderStory(
  story: AnyStory,
  meta: AnyMeta,
  args?: Record<string, unknown>,
): Promise<RenderResult> {
  const Composed = composeStory(story, meta) as any;
  await Composed.load();
  return render(<Composed {...(args ?? {})} />);
}
