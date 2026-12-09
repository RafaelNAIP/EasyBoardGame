import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { extractPrompt } from "../core/tutorial-prompt";

/** Single source of the prompt: the same files the README points to, one per site language. */
const TUTORIAL_PROMPT_FILE = path.join(process.cwd(), "docs", "PROMPT-CLEAN-MD.md");
const TUTORIAL_PROMPT_FILE_EN = path.join(process.cwd(), "docs", "PROMPT-CLEAN-MD.en.md");

/**
 * Tutorial prompt in the site language (Phase L): docs/PROMPT-CLEAN-MD.en.md for "en",
 * docs/PROMPT-CLEAN-MD.md for anything else. Since Phase 8 the /tutorial page is rendered per
 * request (CSP nonce): next.config.ts traces both files into the deploy, and a broken file
 * gives an error page instead of an empty prompt (tests/lib/server/tutorial-prompt.test.ts
 * checks both files).
 */
export async function loadTutorialPrompt(locale?: string): Promise<string> {
  const file = locale === "en" ? TUTORIAL_PROMPT_FILE_EN : TUTORIAL_PROMPT_FILE;
  return extractPrompt(await readFile(file, "utf8"));
}
