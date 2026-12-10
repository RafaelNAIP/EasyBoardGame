import { describe, expect, it } from "vitest";
import { AUTH_VARS, authConfigOf, isLoginEnabled, parseEnv } from "@/lib/env";

// Phase C3: the login turns on only with every variable set. None = off (the site works as
// before, as in local dev and CI). Some but not all = the server refuses to start, naming what is missing.

const SECRET = "s".repeat(32);
const FULL = {
  BETTER_AUTH_SECRET: SECRET,
  BETTER_AUTH_URL: "https://easyboardgame.example",
  GOOGLE_CLIENT_ID: "google-id",
  GOOGLE_CLIENT_SECRET: "google-secret",
  GITHUB_CLIENT_ID: "github-id",
  GITHUB_CLIENT_SECRET: "github-secret",
  DATABASE_URL: "postgresql://u:p@h/db",
};

describe("parseEnv · login (C3)", () => {
  it("sem nenhuma variável o login fica desligado", () => {
    expect(authConfigOf(parseEnv({}))).toBeNull();
    // DATABASE_URL alone (RAG) does not turn the login on.
    expect(authConfigOf(parseEnv({ DATABASE_URL: "postgresql://u:p@h/db" }))).toBeNull();
  });

  it("variáveis em branco contam como ausentes", () => {
    const blank = Object.fromEntries(AUTH_VARS.map((v) => [v, "  "]));
    expect(authConfigOf(parseEnv(blank))).toBeNull();
  });

  it("com todas, o login liga com os valores certos", () => {
    expect(authConfigOf(parseEnv(FULL))).toEqual({
      secret: SECRET,
      baseURL: "https://easyboardgame.example",
      databaseUrl: "postgresql://u:p@h/db",
      google: { clientId: "google-id", clientSecret: "google-secret" },
      github: { clientId: "github-id", clientSecret: "github-secret" },
    });
  });

  it.each(AUTH_VARS)("faltando só %s, a subida falha dizendo qual", (missing) => {
    const env: Record<string, string> = { ...FULL };
    delete env[missing];
    expect(() => parseEnv(env)).toThrow(new RegExp(`${missing}.*login`));
  });

  it("login ligado sem DATABASE_URL falha (contas e sessões ficam no banco)", () => {
    const env: Record<string, string> = { ...FULL };
    delete env.DATABASE_URL;
    expect(() => parseEnv(env)).toThrow(/DATABASE_URL.*login/);
  });

  it("segredo com menos de 32 caracteres é recusado, sem mostrar o segredo", () => {
    const short = "curto-demais-123";
    let message = "";
    try {
      parseEnv({ ...FULL, BETTER_AUTH_SECRET: short });
    } catch (e) {
      message = (e as Error).message;
    }
    expect(message).toMatch(/BETTER_AUTH_SECRET.*32/);
    expect(message).not.toContain(short);
  });

  it("BETTER_AUTH_URL precisa ser uma URL http(s) sem caminho", () => {
    expect(() => parseEnv({ ...FULL, BETTER_AUTH_URL: "easyboardgame.example" })).toThrow(/BETTER_AUTH_URL/);
    expect(() => parseEnv({ ...FULL, BETTER_AUTH_URL: "ftp://easyboardgame.example" })).toThrow(/BETTER_AUTH_URL/);
    expect(() => parseEnv({ ...FULL, BETTER_AUTH_URL: "https://easyboardgame.example/pt-BR" })).toThrow(
      /BETTER_AUTH_URL/,
    );
    expect(authConfigOf(parseEnv({ ...FULL, BETTER_AUTH_URL: "http://localhost:3100" }))?.baseURL).toBe(
      "http://localhost:3100",
    );
  });

  it("num deploy da Vercel o endereço precisa ser https", () => {
    expect(() =>
      parseEnv({ ...FULL, BETTER_AUTH_URL: "http://localhost:3100", VERCEL: "1", VERCEL_ENV: "production" }),
    ).toThrow(/BETTER_AUTH_URL.*https/);
    expect(() => parseEnv({ ...FULL, VERCEL: "1", VERCEL_ENV: "production" })).not.toThrow();
  });

  it("barra no fim do endereço é tirada", () => {
    expect(authConfigOf(parseEnv({ ...FULL, BETTER_AUTH_URL: "https://easyboardgame.example/" }))?.baseURL).toBe(
      "https://easyboardgame.example",
    );
  });
});

describe("isLoginEnabled (as páginas só ligam o canto da conta e as estrelas com o login ligado)", () => {
  it("sem as variáveis: false", () => {
    expect(isLoginEnabled(parseEnv({}))).toBe(false);
    expect(isLoginEnabled(parseEnv({ DATABASE_URL: "postgresql://u:p@h/db" }))).toBe(false);
  });

  it("com todas: true", () => {
    expect(isLoginEnabled(parseEnv(FULL))).toBe(true);
  });
});
