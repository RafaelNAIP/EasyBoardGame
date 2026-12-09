import { defineConfig, devices } from "@playwright/test";
import { DEFAULT_MODEL } from "./lib/core/models";

/** Fixed port of the E2E server (not 3000, so it never collides with `npm run dev`). */
const PORT = 3107;

/**
 * Playwright E2E (Phase 7.5): runs against the production build (`next build && next start`), so the
 * build itself is tested too. The LLM is the fake model (E2E_FAKE_LLM=1): no tokens are spent.
 *
 * Every variable the app reads is set here, blank included: process.env wins over `.env.local`
 * (Next never overrides a variable that is already set), so a developer's real keys and PostHog
 * key never reach the E2E.
 */
const E2E_ENV: Record<string, string> = {
  E2E_FAKE_LLM: "1",
  // Local mode with a dummy server key: the request goes through the real key check, and the
  // fake model ignores the key. Not a real key.
  ALLOW_SERVER_KEY: "true",
  LLM_PROVIDER: "anthropic",
  LLM_MODEL: DEFAULT_MODEL,
  LLM_EFFORT: "",
  ANTHROPIC_API_KEY: "e2e-dummy-key",
  OPENAI_API_KEY: "",
  GOOGLE_GENERATIVE_AI_API_KEY: "",
  // Whole manual from the versioned example manual; no database, no embeddings.
  RETRIEVER: "full-text",
  RETRIEVAL_MODE: "",
  ANSWER_STYLE: "",
  MANUALS_DIR: "manuais",
  DATABASE_URL: "",
  EMBEDDINGS_API_KEY: "",
  // Blank PostHog key = PostHog off (server and browser bundle).
  NEXT_PUBLIC_POSTHOG_KEY: "",
  NEXT_PUBLIC_POSTHOG_HOST: "",
  // Not a Vercel deploy (parseEnv refuses E2E_FAKE_LLM there).
  VERCEL: "",
  VERCEL_ENV: "",
  NEXT_TELEMETRY_DISABLED: "1",
};

export default defineConfig({
  testDir: "./e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [["list"]],
  timeout: 30_000,
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/pt-BR`,
    // Always a fresh server with the E2E environment: never reuse one started with real keys.
    reuseExistingServer: false,
    // The production build takes a while.
    timeout: 300_000,
    env: E2E_ENV,
    stdout: "pipe",
    stderr: "pipe",
  },
});
