import { describe, expect, it } from "vitest";
import { FRIENDLY_ERRORS, FRIENDLY_ERRORS_BY_LOCALE, friendlyErrors } from "@/lib/llm/friendly-errors";
import { routing } from "@/i18n/routing";

// Phase L: the route answers errors in the site language. One set of messages per site language,
// with the same keys; pt-BR stays the default (FRIENDLY_ERRORS).

describe("mensagens de erro por idioma", () => {
  it("existe um conjunto para cada idioma do site", () => {
    expect(Object.keys(FRIENDLY_ERRORS_BY_LOCALE).sort()).toEqual([...routing.locales].sort());
  });

  it("os dois idiomas têm as mesmas chaves, nenhuma vazia", () => {
    const pt = Object.keys(FRIENDLY_ERRORS_BY_LOCALE["pt-BR"]).sort();
    expect(Object.keys(FRIENDLY_ERRORS_BY_LOCALE.en).sort()).toEqual(pt);
    for (const set of Object.values(FRIENDLY_ERRORS_BY_LOCALE)) {
      for (const msg of Object.values(set)) expect(msg.trim()).not.toBe("");
    }
  });

  it("o inglês é tradução: nenhuma mensagem igual ao português", () => {
    const pt = FRIENDLY_ERRORS_BY_LOCALE["pt-BR"];
    const en = FRIENDLY_ERRORS_BY_LOCALE.en;
    const same = (Object.keys(pt) as Array<keyof typeof pt>).filter((k) => pt[k] === en[k]);
    expect(same).toEqual([]);
  });

  it("nenhuma mensagem se repete entre idiomas (o navegador reconhece cada uma pelo texto)", () => {
    const all = Object.values(FRIENDLY_ERRORS_BY_LOCALE).flatMap((s) => Object.values(s));
    expect(new Set(all).size).toBe(all.length);
  });

  it("FRIENDLY_ERRORS continua sendo o português (padrão)", () => {
    expect(FRIENDLY_ERRORS).toBe(FRIENDLY_ERRORS_BY_LOCALE["pt-BR"]);
  });

  it("friendlyErrors(idioma) devolve o conjunto do idioma; desconhecido → português", () => {
    expect(friendlyErrors("en").rateLimited).toBe(
      "Too many questions in a short time. Wait a few seconds and try again.",
    );
    expect(friendlyErrors("en").questionTooLong).toMatch(/2,000 characters/);
    expect(friendlyErrors("pt-BR")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors("fr")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors(undefined)).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors(42)).toBe(FRIENDLY_ERRORS);
    // Inherited object keys are not languages (the body comes from the client).
    expect(friendlyErrors("toString")).toBe(FRIENDLY_ERRORS);
    expect(friendlyErrors("__proto__")).toBe(FRIENDLY_ERRORS);
  });
});
