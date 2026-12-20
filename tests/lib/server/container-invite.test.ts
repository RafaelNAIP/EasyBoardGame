import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer } from "@/lib/server/container";
import { PgInviteStore } from "@/lib/infra/pg-invite-store";
import { freeKeys } from "@/lib/server/free-person";

// Phase G4: the container is the only place that picks the invite store and the invite key.

const SECRET = "f".repeat(32);
const ON = { FREE_API_KEY: "sk-ant-free-key-0000", FREE_TIER_SECRET: SECRET, DATABASE_URL: "postgresql://u:p@h/db" };

describe("buildContainer · convites (G4)", () => {
  it("ligado: guarda de convites no Postgres e chave própria para o cookie do convite", () => {
    const free = buildContainer(parseEnv(ON)).free!;
    expect(free.invites).toBeInstanceOf(PgInviteStore);
    expect(free.inviteKey).toBe(freeKeys(SECRET).invite);
    expect(free.inviteKey).not.toBe(free.cookieKey);
    expect(free.inviteKey).not.toBe(SECRET);
  });
  it("desligado: sem grátis não há convites", () => {
    expect(buildContainer(parseEnv({})).free).toBeUndefined();
  });
});
