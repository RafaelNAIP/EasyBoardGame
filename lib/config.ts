import "server-only";
import path from "node:path";
import { ConfigSchema } from "./core/schemas";
import type { Config } from "./core/types";
import { getEnv } from "./env";

/**
 * Monta a Config do domínio a partir do ambiente.
 * Único lugar que sabe que a config vem de env vars — se um dia vier de um
 * arquivo ou de um painel admin, só este arquivo muda.
 */
export function loadConfig(): Config {
  const env = getEnv();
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
      topK: 8,
    },
  } satisfies Config);
}
