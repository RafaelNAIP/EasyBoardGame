import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_TOP_K } from "@/lib/core/limits";

// topK has a single source: the default lives in lib/core/limits.ts; config.ts and the
// container both use it (no second "?? 8").
describe("topK padrão", () => {
  afterEach(() => vi.resetModules());

  it("é 8 e a configuração carregada usa esse valor", async () => {
    expect(DEFAULT_TOP_K).toBe(8);
    vi.resetModules();
    const { loadConfig } = await import("@/lib/config");
    expect(loadConfig().retriever.topK).toBe(DEFAULT_TOP_K);
  });
});
