import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractPrompt } from "../core/tutorial-prompt";

/** Single source of the prompt: the same file the README points to. */
export const TUTORIAL_PROMPT_FILE = path.join(process.cwd(), "docs", "PROMPT-CLEAN-MD.md");

/**
 * Tutorial prompt, read from docs/PROMPT-CLEAN-MD.md. The /tutorial page is static:
 * this runs at build time, and a broken file fails the build (better than an empty prompt).
 */
export async function loadTutorialPrompt(): Promise<string> {
  return extractPrompt(await readFile(TUTORIAL_PROMPT_FILE, "utf8"));
}
