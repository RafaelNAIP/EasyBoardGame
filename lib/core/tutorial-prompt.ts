/** O documento não tem o bloco do prompt (ou ele está vazio ou sem fechar). */
export class PromptNotFoundError extends Error {
  constructor(detail: string) {
    super(`Prompt do tutorial não encontrado: ${detail}`);
    this.name = "PromptNotFoundError";
  }
}

const OPEN = "````text";
const CLOSE = "````";

/**
 * Extrai o prompt do tutorial de docs/PROMPT-CLEAN-MD.md: o texto entre a primeira linha
 * "````text" e a linha "````" seguinte. Quatro crases porque o prompt tem blocos de ``` dentro.
 * As cercas precisam estar sozinhas na linha. Devolve com "\n", mesmo se o arquivo usar "\r\n".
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
