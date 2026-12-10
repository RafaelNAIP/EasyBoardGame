import { defineConfig, devices } from "@playwright/test";
import { DEFAULT_MODEL } from "./lib/core/models";
import { LOGIN_PORT, PORT, STRICT_PORT } from "./e2e/servers";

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
  // Phase 12: no question limit on the main server (the strict one sets it).
  E2E_QUESTION_LIMIT: "",
  // Login off (phase C): blank values win over a filled .env.local, which `next start` also reads.
  // Without these, a developer's real login settings and the blank DATABASE_URL above would make
  // a half-on login and the server would refuse to start. The login-on server sets dummies.
  BETTER_AUTH_SECRET: "",
  BETTER_AUTH_URL: "",
  GOOGLE_CLIENT_ID: "",
  GOOGLE_CLIENT_SECRET: "",
  GITHUB_CLIENT_ID: "",
  GITHUB_CLIENT_SECRET: "",
  DATABASE_URL_UNPOOLED: "",
};

/** Same environment, but like a deploy: no server key, so a question without the user's key is refused. */
const STRICT_ENV: Record<string, string> = {
  ...E2E_ENV,
  ALLOW_SERVER_KEY: "false",
  ANTHROPIC_API_KEY: "",
  E2E_QUESTION_LIMIT: "1",
};

/** Same environment with the login on. Dummy values only: no real OAuth app, no reachable database. */
const LOGIN_ENV: Record<string, string> = {
  ...E2E_ENV,
  BETTER_AUTH_SECRET: "e2e-dummy-secret-not-used-anywhere-else-0000",
  BETTER_AUTH_URL: `http://localhost:${LOGIN_PORT}`,
  GOOGLE_CLIENT_ID: "e2e-google-id",
  GOOGLE_CLIENT_SECRET: "e2e-google-secret",
  GITHUB_CLIENT_ID: "e2e-github-id",
  GITHUB_CLIENT_SECRET: "e2e-github-secret",
  DATABASE_URL: "postgresql://e2e:e2e@127.0.0.1:1/e2e",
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
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    // Phase 12: the main flow on a small touch screen (Chromium with a phone viewport).
    { name: "mobile", testMatch: "**/smoke.spec.ts", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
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
    {
      // Starts only after the first server is up, i.e. after the build: it reuses that build.
      command: `npm run start -- -p ${STRICT_PORT}`,
      url: `http://localhost:${STRICT_PORT}/pt-BR`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: STRICT_ENV,
      stdout: "pipe",
      stderr: "pipe",
    },
    {
      // Phase C6: login on, nobody signed in (same build).
      command: `npm run start -- -p ${LOGIN_PORT}`,
      url: `http://localhost:${LOGIN_PORT}/pt-BR`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: LOGIN_ENV,
      stdout: "pipe",
      stderr: "pipe",
    },
  ],
});
