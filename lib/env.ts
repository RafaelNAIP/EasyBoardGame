import "server-only";
import { z } from "zod";
import { LLM_EFFORTS } from "./core/types";

/**
 * Validação das variáveis de ambiente (borda). Falha cedo e com mensagem clara
 * se faltar a API key do provedor escolhido.
 */
const EnvSchema = z
  .object({
    LLM_PROVIDER: z.enum(["anthropic", "openai"]).default("anthropic"),
    // Plano grátis travado no Haiku 5.5 low (comparação da F9 em docs/LIMITES.md).
    LLM_MODEL: z.string().min(1).default("claude-haiku-5-5"),
    LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(8000),
    // Vazio ou ausente = "low".
    LLM_EFFORT: z.preprocess((v) => (v === "" ? undefined : v), z.enum(LLM_EFFORTS).default("low")),
    RETRIEVER: z.enum(["full-text", "vector"]).default("full-text"),
    MANUALS_DIR: z.string().min(1).default("manuais"),
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    if (env.LLM_PROVIDER === "anthropic" && !env.ANTHROPIC_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ANTHROPIC_API_KEY"],
        message: "ANTHROPIC_API_KEY é obrigatória com LLM_PROVIDER=anthropic (ver .env.example)",
      });
    }
    if (env.LLM_PROVIDER === "openai" && !env.OPENAI_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["OPENAI_API_KEY"],
        message: "OPENAI_API_KEY é obrigatória com LLM_PROVIDER=openai",
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

let cached: Env | undefined;

export function getEnv(): Env {
  // TODO: considerar validar no boot (instrumentation.ts) em vez de no 1º request.
  cached ??= EnvSchema.parse(process.env);
  return cached;
}
