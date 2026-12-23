import "server-only";
import { z } from "zod";
import { DEFAULT_MODEL } from "./core/models";
import { LLM_EFFORTS, RETRIEVAL_MODES, RETRIEVER_KINDS } from "./core/types";
import { LLM_PROVIDERS, providerOfModel, type LlmProviderId } from "./core/providers";
import { POSTHOG_EU_HOST } from "./analytics/posthog";

/** Environment variable holding each provider's server key. */
const SERVER_KEY_VARS = {
  anthropic: "ANTHROPIC_API_KEY",
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  openai: "OPENAI_API_KEY",
} as const satisfies Record<LlmProviderId, string>;

/** Empty string counts as "not set" (an `.env` line with nothing after the `=`). */
const emptyToUndefined = (v: unknown) => (v === "" ? undefined : v);

/** Trims a string; blank becomes "not set". */
const trimToUndefined = (v: unknown) => (typeof v === "string" ? v.trim() || undefined : v);

/**
 * Environment variable validation (edge). Fails early with a clear message
 * if the chosen provider's API key is missing.
 */
const EnvSchema = z
  .object({
    LLM_PROVIDER: z.enum(LLM_PROVIDERS).default("anthropic"),
    // Default model: Haiku 5.5 low (F9 comparison in docs/LIMITES.md). With their own
    // key, users can pick another one (F10).
    LLM_MODEL: z.string().min(1).default(DEFAULT_MODEL),
    LLM_MAX_OUTPUT_TOKENS: z.coerce.number().int().positive().default(8000),
    // Empty or missing = "low".
    LLM_EFFORT: z.preprocess(emptyToUndefined, z.enum(LLM_EFFORTS).default("low")),
    RETRIEVER: z.enum(RETRIEVER_KINDS).default("full-text"),
    MANUALS_DIR: z.string().min(1).default("manuais"),
    // F10 · bring your own key. "true" = with no key in the header, use the server key of LLM_PROVIDER (local mode).
    // Default "false": if you forget it on deploy, nobody spends your key.
    ALLOW_SERVER_KEY: z
      .enum(["true", "false"], {
        errorMap: () => ({ message: 'ALLOW_SERVER_KEY deve ser "true" ou "false"' }),
      })
      .default("false")
      .transform((v) => v === "true"),
    ANTHROPIC_API_KEY: z.string().optional(),
    OPENAI_API_KEY: z.string().optional(),
    GOOGLE_GENERATIVE_AI_API_KEY: z.string().optional(),
    // Phase R (RETRIEVER=vector): Neon Postgres + the server's OpenAI key for embeddings only.
    DATABASE_URL: z.preprocess(emptyToUndefined, z.string().optional()),
    EMBEDDINGS_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
    // Empty = the PostHog flag retrieval_mode decides per visitor; rag | full_context fixes the mode.
    RETRIEVAL_MODE: z.preprocess(
      emptyToUndefined,
      z
        .enum(RETRIEVAL_MODES, {
          errorMap: () => ({ message: 'RETRIEVAL_MODE deve ser "full_context" ou "rag" (ou vazio)' }),
        })
        .optional(),
    ),
    // Phase X, experiment 001. Empty = the PostHog flag answer_style decides per conversation;
    // control | short_first fixes the style (evals, local).
    ANSWER_STYLE: z.preprocess(
      emptyToUndefined,
      z
        .enum(["control", "short_first"], {
          errorMap: () => ({ message: 'ANSWER_STYLE deve ser "control" ou "short_first" (ou vazio)' }),
        })
        .optional(),
    ),
    // Phase M: PostHog's PUBLIC project key (also inlined in the browser bundle). Blank = PostHog off.
    NEXT_PUBLIC_POSTHOG_KEY: z.preprocess(trimToUndefined, z.string().optional()),
    // Anything that is not https (blank included) falls back to the EU region.
    NEXT_PUBLIC_POSTHOG_HOST: z.preprocess(
      trimToUndefined,
      z
        .string()
        .optional()
        .transform((host) => (host?.startsWith("https://") ? host : POSTHOG_EU_HOST)),
    ),
    // Phase 7.5 · Playwright E2E: "1" = a fake model answers instead of the LLM (no tokens spent).
    // Blank or "0" = off. Never allowed on a Vercel deploy (lock below).
    E2E_FAKE_LLM: z.preprocess(
      emptyToUndefined,
      z
        .enum(["1", "0"], { errorMap: () => ({ message: 'E2E_FAKE_LLM deve ser "1" ou "0" (ou vazio)' }) })
        .default("0")
        .transform((v) => v === "1"),
    ),
    // Phase 12 · Playwright E2E: questions allowed per IP per hour (in-memory counter), so the E2E reaches
    // the "too many questions" screen with a few requests. Blank = no limit. Never on a Vercel deploy.
    // With RETRIEVER=vector it also replaces the RAG counter kept in the database (local evals).
    E2E_QUESTION_LIMIT: z.preprocess(
      emptyToUndefined,
      z.coerce
        .number({ invalid_type_error: "E2E_QUESTION_LIMIT deve ser um inteiro positivo (ou vazio)" })
        .int("E2E_QUESTION_LIMIT deve ser um inteiro positivo (ou vazio)")
        .positive("E2E_QUESTION_LIMIT deve ser um inteiro positivo (ou vazio)")
        .optional(),
    ),
    // Phase C3 · login (Better Auth with Google and GitHub). All blank = login off (the site works
    // as before). All of them, plus DATABASE_URL, turn it on; some but not all is a boot error.
    BETTER_AUTH_SECRET: z.preprocess(trimToUndefined, z.string().optional()),
    BETTER_AUTH_URL: z.preprocess(trimToUndefined, z.string().optional()),
    GOOGLE_CLIENT_ID: z.preprocess(trimToUndefined, z.string().optional()),
    GOOGLE_CLIENT_SECRET: z.preprocess(trimToUndefined, z.string().optional()),
    GITHUB_CLIENT_ID: z.preprocess(trimToUndefined, z.string().optional()),
    GITHUB_CLIENT_SECRET: z.preprocess(trimToUndefined, z.string().optional()),
    // Phase G2 · free test with a US$ 5 monthly cap (docs/PLANO-TESTE-GRATIS.md). It turns on only with
    // FREE_API_KEY + FREE_TIER_SECRET + DATABASE_URL and FREE_TIER not "off". None of the two = off (the
    // site works as before); only one = boot error. "off" switches it off without touching the rest.
    FREE_TIER: z.preprocess(
      trimToUndefined,
      z
        .enum(["on", "off"], { errorMap: () => ({ message: 'FREE_TIER deve ser "on" ou "off" (ou vazio)' }) })
        .default("on"),
    ),
    FREE_API_KEY: z.preprocess(trimToUndefined, z.string().optional()),
    FREE_TIER_SECRET: z.preprocess(trimToUndefined, z.string().optional()),
    // Set by Vercel itself: VERCEL=1 and VERCEL_ENV = production | preview | development.
    VERCEL: z.string().optional(),
    VERCEL_ENV: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    // Production lock: no free trial. On a Vercel deploy (production or preview, both
    // with a public URL), the server key never serves visitors, even with the flag on.
    // Only `vercel dev` on your computer (VERCEL_ENV=development) may use the flag.
    const onVercelDeploy = isPublicSite(env);
    if (env.ALLOW_SERVER_KEY && onVercelDeploy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ALLOW_SERVER_KEY"],
        message:
          "ALLOW_SERVER_KEY=true não é permitido num deploy da Vercel: qualquer visitante usaria a chave do servidor. Remova a variável.",
      });
    }
    // Same lock for the fake model: on a public deploy every visitor would get the canned answer.
    if (env.E2E_FAKE_LLM && onVercelDeploy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["E2E_FAKE_LLM"],
        message:
          "E2E_FAKE_LLM=1 não é permitido num deploy da Vercel: o modelo falso responderia aos visitantes. Remova a variável.",
      });
    }
    if (env.E2E_QUESTION_LIMIT !== undefined && onVercelDeploy) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["E2E_QUESTION_LIMIT"],
        message:
          "E2E_QUESTION_LIMIT não é permitido num deploy da Vercel: visitantes seriam bloqueados por um limite de teste. Remova a variável.",
      });
    }
    // The server key belongs to LLM_PROVIDER: it is only required with the flag on (local mode, evals).
    const keyVar = SERVER_KEY_VARS[env.LLM_PROVIDER];
    if (env.ALLOW_SERVER_KEY && !env[keyVar]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [keyVar],
        message: `${keyVar} é obrigatória com ALLOW_SERVER_KEY=true e LLM_PROVIDER=${env.LLM_PROVIDER} (ver .env.example)`,
      });
    }
    // RAG needs the database and the embeddings key; checked here so the server fails at boot, not mid-question.
    if (env.RETRIEVER === "vector") {
      if (!env.DATABASE_URL || !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DATABASE_URL"],
          message: "DATABASE_URL (postgresql://…) é obrigatória com RETRIEVER=vector (ver .env.example)",
        });
      }
      if (!env.EMBEDDINGS_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["EMBEDDINGS_API_KEY"],
          message: "EMBEDDINGS_API_KEY é obrigatória com RETRIEVER=vector (ver .env.example)",
        });
      }
    }
    if (env.RETRIEVAL_MODE === "rag" && env.RETRIEVER !== "vector") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["RETRIEVAL_MODE"],
        message: "RETRIEVAL_MODE=rag exige RETRIEVER=vector (o banco com os trechos)",
      });
    }
    // Login (C3): all or nothing, so a half-configured deploy fails at boot instead of at sign-in.
    const authSet = AUTH_VARS.filter((name) => env[name] !== undefined);
    if (authSet.length > 0) {
      for (const name of AUTH_VARS) {
        if (env[name] === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [name],
            message: `${name} falta: o login precisa de todas estas variáveis (${AUTH_VARS.join(", ")}) ou de nenhuma`,
          });
        }
      }
      if (!env.DATABASE_URL || !/^postgres(ql)?:\/\//.test(env.DATABASE_URL)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DATABASE_URL"],
          message: "DATABASE_URL (postgresql://…) é obrigatória com o login ligado (contas e sessões ficam no banco)",
        });
      }
      // Never echo the secret itself in the message.
      if (env.BETTER_AUTH_SECRET !== undefined && env.BETTER_AUTH_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["BETTER_AUTH_SECRET"],
          message: "BETTER_AUTH_SECRET precisa de pelo menos 32 caracteres (ex.: openssl rand -base64 32)",
        });
      }
      if (env.BETTER_AUTH_URL !== undefined) {
        const url = authOrigin(env.BETTER_AUTH_URL);
        if (url === null) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["BETTER_AUTH_URL"],
            message: "BETTER_AUTH_URL deve ser o endereço do site, http(s)://… sem caminho (ex.: http://localhost:3100)",
          });
        } else if (onVercelDeploy && !url.startsWith("https://")) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["BETTER_AUTH_URL"],
            message: "BETTER_AUTH_URL precisa ser https num deploy da Vercel (o cookie da sessão é Secure)",
          });
        }
      }
    }
    // Free test (G2): both variables or none. Values are never echoed in the messages.
    if (env.FREE_TIER !== "off") {
      if ((env.FREE_API_KEY === undefined) !== (env.FREE_TIER_SECRET === undefined)) {
        const missing = env.FREE_API_KEY === undefined ? "FREE_API_KEY" : "FREE_TIER_SECRET";
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [missing],
          message: `${missing} falta: o teste grátis precisa de FREE_API_KEY e FREE_TIER_SECRET, ou de nenhuma das duas (ou FREE_TIER=off)`,
        });
      }
      if (env.FREE_API_KEY !== undefined && env.FREE_TIER_SECRET !== undefined && (!env.DATABASE_URL || !/^postgres(ql)?:\/\//.test(env.DATABASE_URL))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["DATABASE_URL"],
          message: "DATABASE_URL (postgresql://…) é obrigatória com o teste grátis ligado (os contadores ficam no banco)",
        });
      }
      if (env.FREE_TIER_SECRET !== undefined && env.FREE_TIER_SECRET.length < 32) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["FREE_TIER_SECRET"],
          message: "FREE_TIER_SECRET precisa de pelo menos 32 caracteres (ex.: openssl rand -base64 32)",
        });
      }
    }
    // The default model must belong to the server's provider (claude-… anthropic, gemini-… google, gpt-… openai).
    const modelProvider = providerOfModel(env.LLM_MODEL);
    if (modelProvider && modelProvider !== env.LLM_PROVIDER) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["LLM_MODEL"],
        message: `LLM_MODEL=${env.LLM_MODEL} é um modelo de ${modelProvider}, mas LLM_PROVIDER=${env.LLM_PROVIDER}`,
      });
    }
  });

export type Env = z.infer<typeof EnvSchema>;

/** Variables that turn the login on (Phase C3): all or none. */
export const AUTH_VARS = [
  "BETTER_AUTH_SECRET",
  "BETTER_AUTH_URL",
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET",
] as const;

/** What the login needs, already validated by parseEnv. */
export interface AuthConfig {
  secret: string;
  baseURL: string;
  databaseUrl: string;
  google: { clientId: string; clientSecret: string };
  github: { clientId: string; clientSecret: string };
}

/** The origin of an http(s) URL without a path ("/" allowed), or null for anything else. */
function authOrigin(raw: string): string | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.pathname !== "/" || url.search || url.hash) return null;
  return url.origin;
}

/** The login settings, or null when it is off (none of AUTH_VARS set). parseEnv already checked them. */
export function authConfigOf(env: Env): AuthConfig | null {
  if (AUTH_VARS.every((name) => env[name] === undefined)) return null;
  return {
    secret: env.BETTER_AUTH_SECRET!,
    baseURL: authOrigin(env.BETTER_AUTH_URL!)!,
    databaseUrl: env.DATABASE_URL!,
    google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: env.GOOGLE_CLIENT_SECRET! },
    github: { clientId: env.GITHUB_CLIENT_ID!, clientSecret: env.GITHUB_CLIENT_SECRET! },
  };
}

/** What the free test needs, already validated by parseEnv. */
export interface FreeTierConfig {
  apiKey: string;
  secret: string;
  databaseUrl: string;
}

/** The free test settings, or null when it is off (FREE_TIER=off, or neither variable set). */
export function freeTierConfigOf(env: Env): FreeTierConfig | null {
  if (env.FREE_TIER === "off" || env.FREE_API_KEY === undefined || env.FREE_TIER_SECRET === undefined) return null;
  return { apiKey: env.FREE_API_KEY, secret: env.FREE_TIER_SECRET, databaseUrl: env.DATABASE_URL! };
}

/** Login on (every auth variable set)? Pages show the account corner and the stars only then. */
export function isLoginEnabled(env: Env = getEnv()): boolean {
  return authConfigOf(env) !== null;
}

/** A Vercel deploy with a public URL (production or preview)? false on a computer, in CI and in `vercel dev`. */
export function isPublicSite(env: Pick<Env, "VERCEL" | "VERCEL_ENV"> = getEnv()): boolean {
  return Boolean(env.VERCEL) && env.VERCEL_ENV !== "development";
}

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
  // TODO: consider validating at boot (instrumentation.ts) instead of on the first request.
  cached ??= parseEnv(process.env);
  return cached;
}

/** Key used when the user doesn't send theirs: LLM_PROVIDER's. Only exists with ALLOW_SERVER_KEY=true. */
export function serverApiKey(env: Env): string | undefined {
  return env.ALLOW_SERVER_KEY ? env[SERVER_KEY_VARS[env.LLM_PROVIDER]] : undefined;
}
