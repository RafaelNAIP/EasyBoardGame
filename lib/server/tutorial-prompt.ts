import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractPrompt } from "../core/tutorial-prompt";

/** Single source of the prompt: the same files the README points to, one per site language. */
export const TUTORIAL_PROMPT_FILE = path.join(process.cwd(), "docs", "PROMPT-CLEAN-MD.md");
export const TUTORIAL_PROMPT_FILE_EN = path.join(process.cwd(), "docs", "PROMPT-CLEAN-MD.en.md");

/**
 * Tutorial prompt in the site language (Phase L): docs/PROMPT-CLEAN-MD.en.md for "en",
 * docs/PROMPT-CLEAN-MD.md for anything else. The /tutorial page is static: this runs at
 * build time, and a broken file fails the build (better than an empty prompt).
 */
export async function loadTutorialPrompt(locale?: string): Promise<string> {
  const file = locale === "en" ? TUTORIAL_PROMPT_FILE_EN : TUTORIAL_PROMPT_FILE;
  return extractPrompt(await readFile(file, "utf8"));
}
