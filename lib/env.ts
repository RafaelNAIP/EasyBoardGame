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
    // Modelo padrão: Haiku 5.5 low (comparação da F9 em docs/LIMITES.md). Com a própria
    // chave, a pessoa pode escolher outro (F10).
    LLM_MODEL: z.string().min(1).default("claude-haiku-5-5"),
    LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(8000),
    // Vazio ou ausente = "low".
    LLM_EFFORT: z.preprocess((v) => (v === "" ? undefined : v), z.enum(LLM_EFFORTS).default("low")),
    RETRIEVER: z.enum(["full-text", "vector"]).default("full-text"),
    MANUALS_DIR: z.string().min(1).default("manuais"),
    // F10 · traga sua chave. "true" = sem chave no header, usa a ANTHROPIC_API_KEY (modo local).
    // Padrão "false": se esquecer no deploy, ninguém gasta a sua chave.
    ALLOW_SERVER_KEY: z
      .enum(["true", "false"], {
        errorMap: () => ({ message: 'ALLOW_SERVER_KEY deve ser "true" ou "false"' }),
      })
      .default("false")
      .transform((v) => v === "true"),
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    // Definidas pela própria Vercel: VERCEL=1 e VERCEL_ENV = production | preview | development.
    VERCEL: z.string().optional(),
    VERCEL_ENV: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    // Trava de produção: sem teste grátis. Num deploy da Vercel (production ou preview, ambos
    // com URL pública), a chave do servidor nunca atende visitante, nem com a flag ligada.
    // Só o `vercel dev` no computador (VERCEL_ENV=development) pode usar a flag.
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

/** Valida um conjunto de variáveis (exportada para os testes). Lança com mensagem clara. */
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

/** Chave usada quando a pessoa não manda a dela. Só existe com ALLOW_SERVER_KEY=true. */
export function serverApiKey(env: Env): string | undefined {
  return env.ALLOW_SERVER_KEY ? env.ANTHROPIC_API_KEY : undefined;
}
