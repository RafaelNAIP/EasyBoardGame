import { afterEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "@/lib/env";
import { buildContainer, getContainer, getStore } from "@/lib/server/container";
import type { GenerationRecord } from "@/lib/server/llm-telemetry";

// Phase 7 (M7): one visitor secret, the anonymous id computed once per request (container.visitorId),
// and the flags and the traces seeing that same id. The fixed values below are the lock of
// experiment 001 (same as tests/lib/server/flags.test.ts): they must NEVER change.

const IP = "203.0.113.9";
const SESSION = "sessao-0123456789abcdef";
/** anonymousVisitorId(IP, SESSION, "segredo-fixo") with the code of 2026-12-09. */
const FIXED_SESSION_ID = "anon_6347f6928fd6e4139ca6f635e0fa71a7";
/** anonymousVisitorId(IP, null, "segredo-fixo") with the code of 2026-12-09. */
const FIXED_IP_ID = "anon_0db1094ed34fe59d4198059635dd9b9a";

const RECORD: GenerationRecord = {
  traceId: "7c1d2e3f-0000-4000-8000-000000000001",
  gameId: "rainbow-six-siege",
  model: "claude-haiku-5-5",
  provider: "anthropic",
  latencyMs: 1000,
  inputTokens: 1,
  outputTokens: 1,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
  finishReason: "stop",
  retrievalMode: "full_context",
  answerStyle: "control",
  chunkIds: [],
  error: null,
};

/** Fake fetch for PostHog: records the path and the distinct_id of every call. */
function stubPosthog() {
  const calls: { path: string; distinctId: string }[] = [];
  vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { distinct_id: string };
    calls.push({ path: new URL(String(url)).pathname, distinctId: body.distinct_id });
    return new Response(JSON.stringify({ flags: {} }));
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("buildContainer · id anônimo (trava do experimento 001)", () => {
  it("o segredo é a EMBEDDINGS_API_KEY: mesma sessão → o mesmo id de hoje", () => {
    const c = buildContainer(parseEnv({ EMBEDDINGS_API_KEY: "segredo-fixo" }));
    expect(c.visitorId(IP, SESSION)).toBe(FIXED_SESSION_ID);
    expect(c.visitorId(IP, null)).toBe(FIXED_IP_ID);
  });

  it("com RAG (RETRIEVER=vector) o segredo é o mesmo: o id não muda", () => {
    const c = buildContainer(
      parseEnv({ RETRIEVER: "vector", DATABASE_URL: "postgresql://u:p@localhost/db", EMBEDDINGS_API_KEY: "segredo-fixo" }),
    );
    expect(c.visitorId(IP, SESSION)).toBe(FIXED_SESSION_ID);
  });

  it("sem EMBEDDINGS_API_KEY: segredo aleatório do processo, estável dentro dele", () => {
    const c = buildContainer(parseEnv({}));
    const id = c.visitorId(IP, null);
    expect(id).toMatch(/^anon_[0-9a-f]{32}$/);
    expect(c.visitorId(IP, null)).toBe(id);
    expect(id).not.toBe(FIXED_IP_ID);
  });
});

describe("buildContainer · flags e traces veem o mesmo visitante", () => {
  it("retrieval_mode, answer_style e o $ai_generation recebem o mesmo id, que é o id fixo", async () => {
    const calls = stubPosthog();
    const c = buildContainer(
      parseEnv({
        RETRIEVER: "vector",
        DATABASE_URL: "postgresql://u:p@localhost/db",
        EMBEDDINGS_API_KEY: "segredo-fixo",
        NEXT_PUBLIC_POSTHOG_KEY: "phc_teste",
      }),
    );
    const id = c.visitorId(IP, SESSION);
    expect(await c.retrieval.flag!(id)).toBe("full_context");
    expect(await c.answerStyle.flag!(id)).toBe("control");
    await c.traces!(id)(RECORD);
    // One /flags call (both flags share it, cached) and one capture, all under the fixed id.
    expect(calls.map((x) => x.distinctId)).toEqual([FIXED_SESSION_ID, FIXED_SESSION_ID]);
    expect(calls[0]!.path).toBe("/flags");
  });

  it("o host da env vai para o PostHog (host não-https cai na EU)", async () => {
    const calls = stubPosthog();
    const urls: string[] = [];
    const inner = globalThis.fetch;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (urls.push(String(url)), inner(url, init)));
    const c = buildContainer(parseEnv({ NEXT_PUBLIC_POSTHOG_KEY: "phc_teste", NEXT_PUBLIC_POSTHOG_HOST: "http://x" }));
    await c.answerStyle.flag!(c.visitorId(IP, SESSION));
    expect(urls).toEqual(["https://eu.i.posthog.com/flags?v=2"]);
    expect(calls).toHaveLength(1);
  });

  it("sem chave do PostHog: nem flags nem traces", () => {
    const c = buildContainer(parseEnv({ EMBEDDINGS_API_KEY: "segredo-fixo" }));
    expect(c.traces).toBeUndefined();
    expect(c.answerStyle.flag).toBeUndefined();
    expect(c.retrieval.flag).toBeUndefined();
  });
});

describe("getStore · as páginas pegam só o store", () => {
  it("é sempre o mesmo store, e é o mesmo do container", () => {
    expect(getStore()).toBe(getStore());
    expect(getContainer().store).toBe(getStore());
  });
});
