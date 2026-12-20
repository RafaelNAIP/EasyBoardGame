import { describe, expect, it } from "vitest";
import { freeTierConfigOf, parseEnv } from "@/lib/env";

// Phase G2: the free test turns on only with FREE_API_KEY + FREE_TIER_SECRET + DATABASE_URL and
// FREE_TIER not "off". None of the two = off (the site is as before). One of them, or no database =
// the server refuses to start, without ever repeating a value.

const KEY = "sk-ant-free-key-0000";
const SECRET = "f".repeat(32);
const DB = "postgresql://u:p@h/db";
const ON = { FREE_API_KEY: KEY, FREE_TIER_SECRET: SECRET, DATABASE_URL: DB };

function message(raw: Record<string, string>): string {
  try {
    parseEnv(raw);
  } catch (e) {
    return (e as Error).message;
  }
  return "";
}

describe("parseEnv · teste grátis (G2)", () => {
  it("sem nenhuma variável: desligado, o site fica como hoje", () => {
    expect(freeTierConfigOf(parseEnv({}))).toBeNull();
    expect(freeTierConfigOf(parseEnv({ DATABASE_URL: DB }))).toBeNull();
  });

  it("com as duas e o banco: liga, com os valores certos", () => {
    expect(freeTierConfigOf(parseEnv(ON))).toEqual({ apiKey: KEY, secret: SECRET, databaseUrl: DB });
  });

  it("FREE_TIER vazio, 'on' ou espaços = ligado", () => {
    for (const v of ["", "on", "  "]) expect(freeTierConfigOf(parseEnv({ ...ON, FREE_TIER: v })), v).not.toBeNull();
  });

  it("FREE_TIER=off desliga sem erro, mesmo com tudo configurado", () => {
    expect(freeTierConfigOf(parseEnv({ ...ON, FREE_TIER: "off" }))).toBeNull();
  });

  it("FREE_TIER=off aceita até configuração pela metade (desliga sem reclamar)", () => {
    expect(() => parseEnv({ FREE_TIER: "off", FREE_API_KEY: KEY })).not.toThrow();
    expect(() => parseEnv({ FREE_TIER: "off", ...ON, DATABASE_URL: "" })).not.toThrow();
  });

  it("FREE_TIER com outro valor é erro claro", () => {
    expect(message({ ...ON, FREE_TIER: "talvez" })).toMatch(/FREE_TIER.*"on" ou "off"/);
  });

  it("só a chave: erro dizendo que falta o segredo", () => {
    expect(message({ FREE_API_KEY: KEY, DATABASE_URL: DB })).toMatch(/FREE_TIER_SECRET.*FREE_API_KEY/);
  });

  it("só o segredo: erro dizendo que falta a chave", () => {
    expect(message({ FREE_TIER_SECRET: SECRET, DATABASE_URL: DB })).toMatch(/FREE_API_KEY.*FREE_TIER_SECRET/);
  });

  it("as duas sem banco: erro pedindo a DATABASE_URL", () => {
    expect(message({ FREE_API_KEY: KEY, FREE_TIER_SECRET: SECRET })).toMatch(/DATABASE_URL.*teste grátis/);
    expect(message({ FREE_API_KEY: KEY, FREE_TIER_SECRET: SECRET, DATABASE_URL: "mysql://x" })).toMatch(/DATABASE_URL/);
  });

  it("segredo com menos de 32 caracteres é recusado", () => {
    expect(message({ ...ON, FREE_TIER_SECRET: "curto" })).toMatch(/FREE_TIER_SECRET.*32/);
    expect(() => parseEnv({ ...ON, FREE_TIER_SECRET: "x".repeat(32) })).not.toThrow();
    expect(message({ ...ON, FREE_TIER_SECRET: "x".repeat(31) })).toMatch(/32/);
  });

  it("os erros nunca repetem a chave, o segredo nem a URL do banco", () => {
    const cases: Record<string, string>[] = [
      { FREE_API_KEY: KEY },
      { FREE_TIER_SECRET: "segredo-curto-demais" },
      { FREE_API_KEY: KEY, FREE_TIER_SECRET: "segredo-curto-demais", DATABASE_URL: DB },
      { FREE_API_KEY: KEY, FREE_TIER_SECRET: SECRET, DATABASE_URL: "mysql://u:senha-do-banco@h/db" },
    ];
    for (const raw of cases) {
      const m = message(raw);
      expect(m).not.toBe("");
      for (const secret of [KEY, "segredo-curto-demais", SECRET, "senha-do-banco", DB]) expect(m).not.toContain(secret);
    }
  });

  it("valores em branco contam como ausentes", () => {
    expect(freeTierConfigOf(parseEnv({ FREE_API_KEY: " ", FREE_TIER_SECRET: "", DATABASE_URL: DB }))).toBeNull();
  });

  it("a trava de ALLOW_SERVER_KEY num deploy da Vercel continua igual", () => {
    expect(() => parseEnv({ ALLOW_SERVER_KEY: "true", ANTHROPIC_API_KEY: "k", VERCEL: "1", VERCEL_ENV: "production" })).toThrow(
      /ALLOW_SERVER_KEY=true não é permitido/,
    );
    // The free tier is on, but the lock still stands.
    expect(() =>
      parseEnv({ ...ON, ALLOW_SERVER_KEY: "true", ANTHROPIC_API_KEY: "k", VERCEL: "1", VERCEL_ENV: "preview" }),
    ).toThrow(/ALLOW_SERVER_KEY=true não é permitido/);
  });

  it("o grátis liga num deploy da Vercel (é para isso que existe)", () => {
    expect(freeTierConfigOf(parseEnv({ ...ON, VERCEL: "1", VERCEL_ENV: "production" }))).not.toBeNull();
  });
});
