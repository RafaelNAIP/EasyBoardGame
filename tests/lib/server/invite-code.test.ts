import { describe, expect, it } from "vitest";
import { generateInviteCode, generateInviteId, hashInviteCode, isInviteCodeFormat } from "@/lib/server/invite-code";

// Phase G4: the invite code is random (at least 128 bits), safe in a URL, and only its hash is stored.

describe("generateInviteCode", () => {
  it("tem 192 bits (32 caracteres de base64url), só caracteres seguros em URL", () => {
    const code = generateInviteCode();
    expect(code).toMatch(/^[A-Za-z0-9_-]{32}$/);
    expect(isInviteCodeFormat(code)).toBe(true);
  });
  it("não repete (1000 códigos, todos diferentes)", () => {
    const seen = new Set(Array.from({ length: 1000 }, generateInviteCode));
    expect(seen.size).toBe(1000);
  });
  it("os 6 bits de cada caractere variam: cada posição já viu pelo menos 20 símbolos diferentes", () => {
    const codes = Array.from({ length: 500 }, generateInviteCode);
    for (let i = 0; i < 31; i++) expect(new Set(codes.map((c) => c[i])).size).toBeGreaterThan(20);
  });
});

describe("generateInviteId", () => {
  it("22 caracteres de base64url, diferente do código", () => {
    const id = generateInviteId();
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(id).not.toBe(generateInviteId());
  });
  it("nunca começa com hífen: na linha de comando ele viraria uma opção e o convite não daria para desligar", () => {
    const ids = Array.from({ length: 5000 }, generateInviteId);
    expect(ids.filter((id) => id.startsWith("-"))).toEqual([]);
  });
});

describe("hashInviteCode", () => {
  it("SHA-256 em hexadecimal, sempre o mesmo para o mesmo código", () => {
    // sha256("abc") is a published test vector.
    expect(hashInviteCode("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    const code = generateInviteCode();
    expect(hashInviteCode(code)).toBe(hashInviteCode(code));
  });
  it("não contém o código e muda com um caractere", () => {
    const code = generateInviteCode();
    expect(hashInviteCode(code)).not.toContain(code);
    expect(hashInviteCode(code)).not.toBe(hashInviteCode(code.slice(0, -1) + (code.endsWith("A") ? "B" : "A")));
  });
});

describe("isInviteCodeFormat", () => {
  it.each([
    ["curto", "abc"],
    ["longo", "a".repeat(33)],
    ["vazio", ""],
    ["caractere fora do alfabeto", "a".repeat(31) + "!"],
    ["com barra", "a".repeat(31) + "/"],
    ["com espaço", "a".repeat(31) + " "],
    ["com quebra de linha", "a".repeat(31) + "\n"],
  ])("recusa %s", (_n, code) => {
    expect(isInviteCodeFormat(code)).toBe(false);
  });
});
