import { render, type RenderResult } from "@testing-library/react";
import { composeStory } from "@storybook/nextjs-vite";

/* eslint-disable @typescript-eslint/no-explicit-any */
// Cada story tem args próprios; o helper é genérico de propósito.
type AnyStory = any;
type AnyMeta = any;

/**
 * Renderiza uma story com os mesmos decorators/parâmetros do Storybook (inclui os mocks
 * de router do Next, criados no `load`). Os testes de componente testam as próprias stories.
 * `args` sobrescreve os args da story (ex.: um vi.fn() no lugar do fn() da story).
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
