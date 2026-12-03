/** The document has no prompt block (or it is empty or never closed). */
export class PromptNotFoundError extends Error {
  constructor(detail: string) {
    super(`Prompt do tutorial não encontrado: ${detail}`);
    this.name = "PromptNotFoundError";
  }
}

const OPEN = "````text";
const CLOSE = "````";

/**
 * Extracts the tutorial prompt from docs/PROMPT-CLEAN-MD.md: the text between the first
 * "````text" line and the next "````" line. Four backticks because the prompt has ``` blocks inside.
 * The fences must be alone on their line. Returns with "\n", even if the file uses "\r\n".
 */
export function extractPrompt(markdown: string): string {
  const lines = markdown.split(/\r?\n/);
  const start = lines.indexOf(OPEN);
  if (start === -1) throw new PromptNotFoundError(`nenhuma linha "${OPEN}"`);
  const end = lines.indexOf(CLOSE, start + 1);
  if (end === -1) throw new PromptNotFoundError(`o bloco "${OPEN}" não fecha com "${CLOSE}"`);
  const prompt = lines.slice(start + 1, end).join("\n");
  if (prompt.trim() === "") throw new PromptNotFoundError("o bloco está vazio");
  return prompt;
}
