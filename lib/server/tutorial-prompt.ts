import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractPrompt } from "../core/tutorial-prompt";

/** Fonte única do prompt: o mesmo arquivo que o README indica. */
export const TUTORIAL_PROMPT_FILE = path.join(process.cwd(), "docs", "PROMPT-CLEAN-MD.md");

/**
 * Prompt do tutorial, lido do docs/PROMPT-CLEAN-MD.md. A página /tutorial é estática:
 * isto roda no build, e um arquivo quebrado faz o build falhar (melhor que um prompt vazio).
 */
export async function loadTutorialPrompt(): Promise<string> {
  return extractPrompt(await readFile(TUTORIAL_PROMPT_FILE, "utf8"));
}
