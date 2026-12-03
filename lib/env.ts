import "server-only";
import { z } from "zod";
import { LLM_EFFORTS } from "./core/types";

/**
 * Environment variable validation (edge). Fails early with a clear message
 * if the chosen provider's API key is missing.
 */
const EnvSchema = z
  .object({
    LLM_PROVIDER: z.enum(["anthropic", "openai"]).default("anthropic"),
    // Default model: Haiku 5.5 low (F9 comparison in docs/LIMITES.md). With their own
    // key, users can pick another one (F10).
    LLM_MODEL: z.string().min(1).default("claude-haiku-5-5"),
    LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(8000),
    // Empty or missing = "low".
    LLM_EFFORT: z.preprocess((v) => (v === "" ? undefined : v), z.enum(LLM_EFFORTS).default("low")),
    RETRIEVER: z.enum(["full-text", "vector"]).default("full-text"),
    MANUALS_DIR: z.string().min(1).default("manuais"),
    // F10 · bring your own key. "true" = with no key in the header, use ANTHROPIC_API_KEY (local mode).
    // Default "false": if you forget it on deploy, nobody spends your key.
    ALLOW_SERVER_KEY: z
      .enum(["true", "false"], {
        errorMap: () => ({ message: 'ALLOW_SERVER_KEY deve ser "true" ou "false"' }),
      })
      .default("false")
      .transform((v) => v === "true"),
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    // Set by Vercel itself: VERCEL=1 and VERCEL_ENV = production | preview | development.
    VERCEL: z.string().optional(),
    VERCEL_ENV: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    // Production lock: no free trial. On a Vercel deploy (production or preview, both
    // with a public URL), the server key never serves visitors, even with the flag on.
    // Only `vercel dev` on your computer (VERCEL_ENV=development) may use the flag.
    const onVercelDeploy = Boolean(env.VERCEL) && env.VERCEL_ENV !== "development";
    if (env.ALLOW_SERVER_KEY && onVercelDeploy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ALLOW_SERVER_KEY"],
        message:
          "ALLOW_SERVER_KEY=true não é permitido num deploy da Vercel: qualquer visitante usaria a chave do servidor. Remova a variável.",
      });
    }
    if (env.LLM_PROVIDER === "anthropic" && env.ALLOW_SERVER_KEY && !env.ANTHROPIC_API_KEY) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ANTHROPIC_API_KEY"],
        message: "ANTHROPIC_API_KEY é obrigatória com ALLOW_SERVER_KEY=true (ver .env.example)",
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

/** Validates a set of variables (exported for the tests). Throws with a clear message. */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const result = EnvSchema.safeParse(raw);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Variáveis de ambiente inválidas: ${issues}`);
  }
  return result.data;
}

let cached: Env | undefined;

export function getEnv(): Env {
  // TODO: considerar validar no boot (instrumentation.ts) em vez de no 1º request.
  cached ??= parseEnv(process.env);
  return cached;
}

/** Key used when the user doesn't send theirs. Only exists with ALLOW_SERVER_KEY=true. */
export function serverApiKey(env: Env): string | undefined {
  return env.ALLOW_SERVER_KEY ? env.ANTHROPIC_API_KEY : undefined;
}
