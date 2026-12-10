import { describe, expect, it } from "vitest";
import { ChatRequestSchema, ConfigSchema, GameIdSchema, GameMetaSchema } from "@/lib/core/schemas";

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

describe("GameMetaSchema · coverColors (capa gerada com as cores do manual)", () => {
  const base = { id: "siege", name: "Siege", manualVersion: "1", language: "pt-BR" };

  it("é opcional", () => {
    expect(GameMetaSchema.safeParse(base).success).toBe(true);
  });

  it("aceita de 1 a 3 cores #rrggbb", () => {
    for (const coverColors of [["#e8862c"], ["#e8862c", "#2f6fb3"], ["#E8862C", "#2f6fb3", "#ffc857"]]) {
      expect(GameMetaSchema.safeParse({ ...base, coverColors }).success).toBe(true);
    }
  });

  it("rejeita lista vazia e mais de 3 cores", () => {
    expect(GameMetaSchema.safeParse({ ...base, coverColors: [] }).success).toBe(false);
    expect(GameMetaSchema.safeParse({ ...base, coverColors: ["#111111", "#222222", "#333333", "#444444"] }).success).toBe(false);
  });

  it("rejeita qualquer coisa que não seja #rrggbb (nada de CSS solto no style)", () => {
    for (const bad of ["red", "#fff", "#12345g", "#123456; background:url(x)", "url(https://x)", "#1234567"]) {
      expect(GameMetaSchema.safeParse({ ...base, coverColors: [bad] }).success).toBe(false);
    }
  });
});

describe("GameMetaSchema · theme (cores do jogo, V5)", () => {
  const base = { id: "siege", name: "Siege", manualVersion: "1", language: "pt-BR" };

  it("é opcional e aceita qualquer parte dos tokens do tema, em #rrggbb", () => {
    expect(GameMetaSchema.safeParse(base).success).toBe(true);
    const theme = { background: "#0f2a1d", "muted-foreground": "#D7C6A8", ring: "#f2a541" };
    expect(GameMetaSchema.parse({ ...base, theme }).theme).toEqual(theme);
  });

  it("rejeita token que não existe (erro de digitação não some calado)", () => {
    for (const key of ["--primary", "primay", "font", "radius", "piece-edge"]) {
      expect(GameMetaSchema.safeParse({ ...base, theme: { [key]: "#111111" } }).success, key).toBe(false);
    }
  });

  it("rejeita valor que não seja #rrggbb (nada de CSS solto no style)", () => {
    for (const bad of ["red", "#fff", "#12345g", "#123456; color:red", "var(--x)", "#1234567"]) {
      expect(GameMetaSchema.safeParse({ ...base, theme: { primary: bad } }).success, bad).toBe(false);
    }
  });
});
