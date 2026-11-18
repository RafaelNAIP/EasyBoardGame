import { describe, expect, it } from "vitest";
import { ChatRequestSchema, ConfigSchema, GameIdSchema } from "@/lib/core/schemas";

describe("GameIdSchema", () => {
  it("aceita slugs", () => {
    expect(GameIdSchema.safeParse("exemplo").success).toBe(true);
    expect(GameIdSchema.safeParse("ticket-to-ride").success).toBe(true);
  });

  it("rejeita path traversal e caracteres fora do slug", () => {
    for (const bad of ["../etc", "a/b", "A", "", "a--b", "-a"]) {
      expect(GameIdSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe("ChatRequestSchema", () => {
  it("rejeita mensagem com role system vinda do cliente", () => {
    const r = ChatRequestSchema.safeParse({
      gameId: "exemplo",
      messages: [{ id: "1", role: "system", parts: [] }],
    });
    expect(r.success).toBe(false);
  });

  it.todo("aceita o body padrão enviado pelo DefaultChatTransport");
  it.todo("rejeita body sem gameId");
});

describe("ConfigSchema · llm.effort", () => {
  const base = {
    llm: { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 8000 },
    retriever: { kind: "full-text", manualsDir: "manuais" },
  };
  const withEffort = (effort: unknown) => ({ ...base, llm: { ...base.llm, effort } });

  it("effort é opcional", () => {
    const r = ConfigSchema.safeParse(base);
    expect(r.success).toBe(true);
    expect(r.data?.llm.effort).toBeUndefined();
  });

  it.each(["low", "medium", "high", "xhigh", "max"])("aceita effort %s", (effort) => {
    expect(ConfigSchema.parse(withEffort(effort)).llm.effort).toBe(effort);
  });

  it.each(["turbo", "LOW", "", 1])("rejeita effort %j", (effort) => {
    expect(ConfigSchema.safeParse(withEffort(effort)).success).toBe(false);
  });
});

describe("GameMetaSchema", () => {
  it.todo("valida manuais/exemplo/meta.json");
  it.todo("z.infer<GameMetaSchema> é atribuível a GameMeta (teste de tipo)");
});
