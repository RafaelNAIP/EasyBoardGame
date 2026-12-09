import "server-only";
import path from "node:path";
import { DEFAULT_TOP_K } from "./core/limits";
import { ConfigSchema } from "./core/schemas";
import type { Config } from "./core/types";
import { getEnv, type Env } from "./env";

/**
 * Builds the domain Config from the environment.
 * The only place that knows the config comes from env vars: if it ever comes from a
 * file or an admin panel, only this file changes.
 */
export function loadConfig(env: Env = getEnv()): Config {
  return ConfigSchema.parse({
    llm: {
      provider: env.LLM_PROVIDER,
      model: env.LLM_MODEL,
      maxOutputTokens: env.LLM_MAX_OUTPUT_TOKENS,
      ...(env.LLM_EFFORT && { effort: env.LLM_EFFORT }),
    },
    retriever: {
      kind: env.RETRIEVER,
      manualsDir: path.resolve(process.cwd(), env.MANUALS_DIR),
      topK: DEFAULT_TOP_K,
    },
  } satisfies Config);
}
