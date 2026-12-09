import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

// Phase 12: E2E_QUESTION_LIMIT=<n> caps questions per IP per hour so the Playwright E2E can reach
// the 429 screen with a handful of requests. Same lock as E2E_FAKE_LLM: never on a public deploy.

describe("parseEnv · E2E_QUESTION_LIMIT", () => {
  it("ausente ou vazio → undefined (sem limite)", () => {
    expect(parseEnv({}).E2E_QUESTION_LIMIT).toBeUndefined();
    expect(parseEnv({ E2E_QUESTION_LIMIT: "" }).E2E_QUESTION_LIMIT).toBeUndefined();
  });

  it("número inteiro positivo → o número", () => {
    expect(parseEnv({ E2E_QUESTION_LIMIT: "2" }).E2E_QUESTION_LIMIT).toBe(2);
  });

  it.each(["0", "-1", "1.5", "abc"])('"%s" é rejeitado', (raw) => {
    expect(() => parseEnv({ E2E_QUESTION_LIMIT: raw })).toThrow(/E2E_QUESTION_LIMIT/);
  });

  it.each([
    ["production", { VERCEL: "1", VERCEL_ENV: "production" }],
    ["preview", { VERCEL: "1", VERCEL_ENV: "preview" }],
    ["VERCEL sem VERCEL_ENV", { VERCEL: "1" }],
    ["VERCEL_ENV desconhecido", { VERCEL: "1", VERCEL_ENV: "staging" }],
  ])("na Vercel (%s) com o limite ligado → erro que cita a variável e a Vercel", (_n, vercel) => {
    expect(() => parseEnv({ E2E_QUESTION_LIMIT: "2", ...vercel })).toThrow(/E2E_QUESTION_LIMIT.*Vercel/);
  });

  it("na Vercel sem a variável → sobe normal", () => {
    expect(parseEnv({ VERCEL: "1", VERCEL_ENV: "production" }).E2E_QUESTION_LIMIT).toBeUndefined();
  });

  it("vercel dev (VERCEL_ENV=development) e fora da Vercel → permitido", () => {
    expect(parseEnv({ E2E_QUESTION_LIMIT: "2", VERCEL: "1", VERCEL_ENV: "development" }).E2E_QUESTION_LIMIT).toBe(2);
    expect(parseEnv({ E2E_QUESTION_LIMIT: "2" }).E2E_QUESTION_LIMIT).toBe(2);
  });
});
