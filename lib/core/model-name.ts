/**
 * Claude model name: "claude-" + lowercase letters, digits, dots and hyphens.
 * Rejects junk and other providers. Shared by the route and the model picker.
 */
export const MODEL_FORMAT = /^claude-[a-z0-9][a-z0-9.-]{0,63}$/;

export function isClaudeModelName(name: string): boolean {
  return MODEL_FORMAT.test(name);
}
