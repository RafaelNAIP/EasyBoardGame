import { describe, expect, it } from "vitest";
import { FREE_COOKIE_NAME, freeKeys, identifyPerson, readPerson } from "@/lib/server/free-person";

// Phase G3: the balance only LOOKS at the cookie: it never creates or renews one.

const keys = freeKeys("s".repeat(32));

describe("readPerson", () => {
  it("cookie válido → o id da pessoa", () => {
    const made = identifyPerson(null, keys.cookie, { secure: false });
    const header = made.setCookie!.split(";")[0]!;
    expect(readPerson(header, keys.cookie)).toBe(made.personId);
  });

  it("sem cookie → null", () => {
    expect(readPerson(null, keys.cookie)).toBeNull();
    expect(readPerson("outro=1", keys.cookie)).toBeNull();
  });

  it("assinatura adulterada ou de outra chave → null", () => {
    const made = identifyPerson(null, keys.cookie, { secure: false });
    const header = made.setCookie!.split(";")[0]!;
    expect(readPerson(`${header}x`, keys.cookie)).toBeNull();
    expect(readPerson(header, freeKeys("t".repeat(32)).cookie)).toBeNull();
    expect(readPerson(`${FREE_COOKIE_NAME}=${made.personId}.`, keys.cookie)).toBeNull();
  });
});
