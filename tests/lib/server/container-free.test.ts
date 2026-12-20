import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer } from "@/lib/server/container";
import { PgUsageStore } from "@/lib/infra/pg-usage-store";
import { freeKeys } from "@/lib/server/free-person";

// Phase G2: the container is the only place that decides the free test exists and which
// implementations serve it. Off unless the key, the secret and the database are all there.

const KEY = "sk-ant-free-key-0000";
const SECRET = "f".repeat(32);
const ON = { FREE_API_KEY: KEY, FREE_TIER_SECRET: SECRET, DATABASE_URL: "postgresql://u:p@h/db" };

describe("buildContainer · teste grátis (G2)", () => {
  it("sem as variáveis o container não tem grátis (o site fica como hoje)", () => {
    expect(buildContainer(parseEnv({})).free).toBeUndefined();
    expect(buildContainer(parseEnv({ DATABASE_URL: ON.DATABASE_URL })).free).toBeUndefined();
  });

  it("FREE_TIER=off desliga", () => {
    expect(buildContainer(parseEnv({ ...ON, FREE_TIER: "off" })).free).toBeUndefined();
  });

  it("ligado: chave do grátis, chave do cookie derivada e o UsageStore do Postgres", () => {
    const free = buildContainer(parseEnv(ON)).free;
    expect(free?.apiKey).toBe(KEY);
    expect(free?.cookieKey).toBe(freeKeys(SECRET).cookie);
    expect(free?.usage).toBeInstanceOf(PgUsageStore);
  });

  it("os contadores são assinados com a chave de contadores, não com a do cookie nem com o segredo", () => {
    const usage = buildContainer(parseEnv(ON)).free!.usage as unknown as { opts: { secret: string } };
    expect(usage.opts.secret).toBe(freeKeys(SECRET).counters);
    expect(usage.opts.secret).not.toBe(freeKeys(SECRET).cookie);
    expect(usage.opts.secret).not.toBe(SECRET);
  });

  it("a chave do grátis não vira a chave do servidor (modo local)", () => {
    expect(buildContainer(parseEnv(ON)).serverApiKey).toBeUndefined();
  });
});
