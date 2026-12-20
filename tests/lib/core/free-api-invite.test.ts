import { describe, expect, it } from "vitest";
import { INVITE_NAME_MAX, parseFreeBalance } from "@/lib/core/api";

// Phase G4: GET /api/free may carry the shop's name (only when it agreed). The screen reads it defensively.

const base = { enabled: true, limit: 15, questionsLeft: 12 };

describe("parseFreeBalance · inviteName", () => {
  it("lê o nome e tira os espaços das pontas", () => {
    expect(parseFreeBalance({ ...base, inviteName: "  Loja Ludo " })).toEqual({ ...base, inviteName: "Loja Ludo" });
  });
  it("sem nome, nome vazio ou em branco: sem o campo", () => {
    expect(parseFreeBalance(base)).toEqual(base);
    expect(parseFreeBalance({ ...base, inviteName: "" })).toEqual(base);
    expect(parseFreeBalance({ ...base, inviteName: "   " })).toEqual(base);
  });
  it("valor estranho não desliga o saldo: só some o nome", () => {
    for (const bad of [1, null, {}, ["x"], true]) expect(parseFreeBalance({ ...base, inviteName: bad })).toEqual(base);
  });
  it("nome enorme é cortado no limite", () => {
    const out = parseFreeBalance({ ...base, inviteName: "x".repeat(500) });
    expect(out.enabled && out.inviteName).toBe("x".repeat(INVITE_NAME_MAX));
  });
  it("convive com bloqueio e data", () => {
    expect(parseFreeBalance({ ...base, code: "free_group_limit", resetsAt: "2027-01-01T03:00:00.000Z", inviteName: "Loja" })).toEqual({
      ...base,
      code: "free_group_limit",
      resetsAt: "2027-01-01T03:00:00.000Z",
      inviteName: "Loja",
    });
  });
});
