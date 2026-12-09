import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

// Phase 7.5: E2E_FAKE_LLM=1 swaps the LLM for a fake model (Playwright, no tokens spent).
// It must never reach a public deploy: there every visitor would get the canned answer.

describe("parseEnv · E2E_FAKE_LLM", () => {
  it("ausente → false (modelo de verdade)", () => {
    expect(parseEnv({}).E2E_FAKE_LLM).toBe(false);
  });

  it.each([
    ["1", true],
    ["0", false],
    ["", false],
  ])('"%s" → %s', (raw, expected) => {
    expect(parseEnv({ E2E_FAKE_LLM: raw }).E2E_FAKE_LLM).toBe(expected);
  });

  it.each(["true", "sim", "yes", "2"])('"%s" é rejeitado (só "1" ou "0")', (raw) => {
    expect(() => parseEnv({ E2E_FAKE_LLM: raw })).toThrow(/E2E_FAKE_LLM/);
  });
});

describe("parseEnv · E2E_FAKE_LLM nunca liga num deploy", () => {
  it.each([
    ["production", { VERCEL: "1", VERCEL_ENV: "production" }],
    ["preview (URL pública também)", { VERCEL: "1", VERCEL_ENV: "preview" }],
    ["VERCEL sem VERCEL_ENV (na dúvida, trava)", { VERCEL: "1" }],
    ["VERCEL_ENV desconhecido", { VERCEL: "1", VERCEL_ENV: "staging" }],
  ])("na Vercel (%s) com a flag ligada → erro que cita a flag e a Vercel", (_n, vercel) => {
    expect(() => parseEnv({ E2E_FAKE_LLM: "1", ...vercel })).toThrow(/E2E_FAKE_LLM.*Vercel/);
  });

  it("na Vercel com a flag desligada ou ausente → sobe normal", () => {
    expect(parseEnv({ VERCEL: "1", VERCEL_ENV: "production", E2E_FAKE_LLM: "0" }).E2E_FAKE_LLM).toBe(false);
    expect(parseEnv({ VERCEL: "1", VERCEL_ENV: "production" }).E2E_FAKE_LLM).toBe(false);
  });

  it("vercel dev no computador (VERCEL_ENV=development) → permitido", () => {
    expect(parseEnv({ E2E_FAKE_LLM: "1", VERCEL: "1", VERCEL_ENV: "development" }).E2E_FAKE_LLM).toBe(true);
  });

  it("fora da Vercel (npm run start do E2E) → permitido", () => {
    expect(parseEnv({ E2E_FAKE_LLM: "1" }).E2E_FAKE_LLM).toBe(true);
  });
});
