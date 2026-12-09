import { describe, expect, it } from "vitest";
import { MemoryRateLimiter } from "@/lib/infra/memory-rate-limiter";

// Phase 12: in-process fixed-window counter, used only by the E2E (E2E_QUESTION_LIMIT).

const HOUR = 3600;
const T0 = Date.parse("2026-12-07T10:00:00Z");

describe("MemoryRateLimiter", () => {
  it("libera até o limite e bloqueia o seguinte, dizendo quanto falta para a janela virar", async () => {
    let clock = T0 + 15 * 60 * 1000;
    const l = new MemoryRateLimiter({ limit: 2, windowSeconds: HOUR, now: () => clock });
    const results = [await l.hit("a"), await l.hit("a"), await l.hit("a")];
    expect(results).toEqual([
      { allowed: true, retryAfterSeconds: 0 },
      { allowed: true, retryAfterSeconds: 0 },
      { allowed: false, retryAfterSeconds: 45 * 60 },
    ]);
    clock = T0 + HOUR * 1000;
    expect((await l.hit("a")).allowed).toBe(true);
  });

  it("cada chave tem a sua contagem", async () => {
    const l = new MemoryRateLimiter({ limit: 1, windowSeconds: HOUR, now: () => T0 });
    expect((await l.hit("a")).allowed).toBe(true);
    expect((await l.hit("b")).allowed).toBe(true);
    expect((await l.hit("a")).allowed).toBe(false);
  });
});
