import { describe, expect, it } from "vitest";
import {
  posthogCapture,
  posthogGenerationEvent,
  visitorTraces,
  type CaptureEvent,
  type GenerationRecord,
} from "@/lib/server/llm-telemetry";
import { anonymousVisitorId } from "@/lib/server/flags";

// Phase O: one trace per answer in PostHog's AI observability ($ai_generation), sent from the
// server. Only numbers, ids and enums: never the question, the answer, the manual or the key.

const OK: GenerationRecord = {
  traceId: "7c1d2e3f-0000-4000-8000-000000000001",
  gameId: "rainbow-six-siege",
  model: "claude-haiku-5-5",
  provider: "anthropic",
  latencyMs: 2950,
  inputTokens: 30,
  outputTokens: 412,
  cacheReadTokens: 48700,
  cacheWriteTokens: 0,
  costUsd: 0.00107,
  finishReason: "stop",
  retrievalMode: "full_context",
  answerStyle: "short_first",
  chunkIds: ["rainbow-six-siege#full"],
  error: null,
};

describe("posthogGenerationEvent", () => {
  it("resposta certa → $ai_generation com os números, o modo, a variante e os trechos", () => {
    expect(posthogGenerationEvent(OK, "anon_abc")).toEqual({
      event: "$ai_generation",
      distinct_id: "anon_abc",
      properties: {
        $process_person_profile: false,
        $ai_trace_id: OK.traceId,
        $ai_session_id: "anon_abc",
        $ai_span_name: "chat",
        $ai_model: "claude-haiku-5-5",
        $ai_provider: "anthropic",
        $ai_stream: true,
        $ai_latency: 2.95,
        $ai_input_tokens: 30,
        $ai_output_tokens: 412,
        $ai_cache_read_input_tokens: 48700,
        $ai_cache_creation_input_tokens: 0,
        $ai_total_cost_usd: 0.00107,
        $ai_cost_passthrough: true,
        $ai_stop_reason: "stop",
        $ai_is_error: false,
        game: "rainbow-six-siege",
        retrieval_mode: "full_context",
        answer_style: "short_first",
        chunk_ids: ["rainbow-six-siege#full"],
        chunk_count: 1,
      },
    });
  });

  it("números desconhecidos (null) ficam de fora, em vez de irem como zero", () => {
    const p = posthogGenerationEvent({ ...OK, costUsd: null, cacheWriteTokens: null, outputTokens: null }, "anon_abc").properties;
    expect(p).not.toHaveProperty("$ai_total_cost_usd");
    expect(p).not.toHaveProperty("$ai_cost_passthrough");
    expect(p).not.toHaveProperty("$ai_cache_creation_input_tokens");
    expect(p).not.toHaveProperty("$ai_output_tokens");
  });

  it("erro do provedor → $ai_is_error, só o tipo do erro e o status HTTP", () => {
    const p = posthogGenerationEvent({ ...OK, error: { kind: "keyRejected", httpStatus: 401 } }, "anon_abc").properties;
    expect(p).toMatchObject({ $ai_is_error: true, $ai_error: "keyRejected", $ai_http_status: 401 });
  });

  it("nunca leva o conteúdo da conversa ($ai_input, $ai_output_choices)", () => {
    const p = posthogGenerationEvent(OK, "anon_abc").properties;
    expect(p).not.toHaveProperty("$ai_input");
    expect(p).not.toHaveProperty("$ai_output_choices");
  });
});

describe("posthogCapture", () => {
  it("POST em /i/v0/e/ com a chave pública do projeto e o evento", async () => {
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    const fetch = (async (url: string, init?: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init?.body)) });
      return new Response("{}", { status: 200 });
    }) as unknown as typeof globalThis.fetch;
    await posthogCapture({ host: "https://eu.i.posthog.com", key: "phc_teste", fetch })(posthogGenerationEvent(OK, "anon_abc"));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("https://eu.i.posthog.com/i/v0/e/");
    expect(calls[0]!.body).toMatchObject({ api_key: "phc_teste", event: "$ai_generation", distinct_id: "anon_abc" });
  });

  it("PostHog fora, com erro ou lento → não lança (a resposta nunca depende do trace)", async () => {
    const failing = (async () => {
      throw new Error("rede");
    }) as unknown as typeof fetch;
    const status500 = (async () => new Response("x", { status: 500 })) as unknown as typeof fetch;
    const hanging = ((_u: unknown, init?: RequestInit) =>
      new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("abort"))))) as unknown as typeof fetch;
    const ev = posthogGenerationEvent(OK, "anon_abc");
    await expect(posthogCapture({ host: "h", key: "k", fetch: failing })(ev)).resolves.toBeUndefined();
    await expect(posthogCapture({ host: "h", key: "k", fetch: status500 })(ev)).resolves.toBeUndefined();
    const started = Date.now();
    await expect(posthogCapture({ host: "h", key: "k", fetch: hanging, timeoutMs: 20 })(ev)).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1000);
  });
});

// Phase 7 (M7): the route computes the anonymous id once (the same the flags get) and the recorder
// only stamps it; what the id is made of is tested in tests/lib/server/flags.test.ts.
describe("visitorTraces · o trace sai com o mesmo id anônimo das flags", () => {
  it("usa o id anônimo que recebeu (o mesmo que sorteia a variante), nunca o IP cru", async () => {
    const sent: CaptureEvent[] = [];
    const id = anonymousVisitorId("203.0.113.9", "sessao-0123456789abcdef", "segredo");
    await visitorTraces(async (e) => void sent.push(e))(id)(OK);
    expect(sent).toEqual([posthogGenerationEvent(OK, id)]);
    expect(JSON.stringify(sent)).not.toContain("203.0.113.9");
  });

  it("cada visitante sai com o seu id", async () => {
    const sent: CaptureEvent[] = [];
    const forVisitor = visitorTraces(async (e) => void sent.push(e));
    await forVisitor("anon_a")(OK);
    await forVisitor("anon_b")(OK);
    expect(sent.map((e) => e.distinct_id)).toEqual(["anon_a", "anon_b"]);
  });
});
