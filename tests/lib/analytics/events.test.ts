import { describe, expect, it, vi } from "vitest";
import { ANALYTICS_EVENTS, track, type AnalyticsClient } from "@/lib/analytics/events";

// Phase M: the event plan, typed with Zod in one file. Each event has a strict schema: an unknown
// field or a value out of format is NOT sent. That's what keeps the BYOK key, the question and the
// answer text out of the analytics, even by mistake.

// Realistic key formats (mixed case, underscores), never a real key.
const FAKE_KEYS = [
  "sk-ant-api03-AbC_dEf-GhIjKlMnOpQrStUvWxYz0123456789",
  "AIzaSyD-FAKE_fakeFAKEfakeFAKEfake123",
  "sk-proj-FAKE_fake1234567890abcdefABCDEF",
];

function fakeClient() {
  const sent: { event: string; properties: Record<string, unknown> }[] = [];
  const client: AnalyticsClient = { capture: (event, properties) => void sent.push({ event, properties }) };
  return { client, sent };
}

const VALID = {
  question_asked: { game: "6-siege", lang: "pt-BR", model: "claude-haiku-5-5", isFirstQuestionInSession: true },
  answer_received: {
    game: "6-siege",
    model: "gpt-6-luna",
    provider: "openai",
    latencyMs: 1830,
    outputTokens: 412,
    costUsd: 0.00061,
    cacheHit: true,
  },
  answer_not_found_shown: { game: "exemplo", lang: "en" },
  answer_feedback: { game: "exemplo", model: "gemini-3.8-flash", value: "down" },
  model_switched: { from: "claude-haiku-5-5", to: "claude-opus-5-5" },
  byok_key_added: { provider: "google" },
  chat_error: { kind: "rateLimited", provider: "anthropic" },
} as const;

describe("plano de eventos", () => {
  it("são exatamente os sete eventos da Fase M", () => {
    expect(Object.keys(ANALYTICS_EVENTS).sort()).toEqual(
      [
        "answer_feedback",
        "answer_not_found_shown",
        "answer_received",
        "byok_key_added",
        "chat_error",
        "model_switched",
        "question_asked",
      ].sort(),
    );
  });

  it.each(Object.entries(VALID))("%s válido é enviado com as mesmas propriedades", (name, props) => {
    const { client, sent } = fakeClient();
    expect(track(client, name as keyof typeof VALID, props as never)).toBe(true);
    expect(sent).toEqual([{ event: name, properties: props }]);
  });

  it("answer_received aceita custo, tokens e cache desconhecidos (null)", () => {
    const { client, sent } = fakeClient();
    const props = { ...VALID.answer_received, outputTokens: null, costUsd: null, cacheHit: null };
    expect(track(client, "answer_received", props)).toBe(true);
    expect(sent).toHaveLength(1);
  });
});

describe("nada sensível sai", () => {
  it.each(Object.keys(VALID))("%s: campo extra (pergunta, resposta, chave) → não envia nada", (name) => {
    for (const extra of [{ question: "Como vence?" }, { answer: "Quem tiver mais pontos." }, { key: FAKE_KEYS[0] }]) {
      const { client, sent } = fakeClient();
      const props = { ...VALID[name as keyof typeof VALID], ...extra };
      expect(track(client, name as keyof typeof VALID, props as never)).toBe(false);
      expect(sent).toEqual([]);
    }
  });

  it.each(FAKE_KEYS)("chave no lugar de um campo de texto → não envia (%s)", (key) => {
    const attempts: [keyof typeof VALID, Record<string, unknown>][] = [
      ["question_asked", { ...VALID.question_asked, game: key }],
      ["question_asked", { ...VALID.question_asked, model: key }],
      ["answer_received", { ...VALID.answer_received, provider: key }],
      ["model_switched", { from: key, to: "claude-opus-5-5" }],
      ["model_switched", { from: "claude-haiku-5-5", to: key }],
      ["byok_key_added", { provider: key }],
      ["chat_error", { kind: key, provider: "anthropic" }],
      ["answer_feedback", { ...VALID.answer_feedback, value: key }],
    ];
    for (const [name, props] of attempts) {
      const { client, sent } = fakeClient();
      expect(track(client, name, props as never), `${name} ${JSON.stringify(props)}`).toBe(false);
      expect(sent).toEqual([]);
    }
  });

  it("formatos inválidos não saem: idioma fora do site, número negativo, feedback fora de up/down", () => {
    const bad: [keyof typeof VALID, Record<string, unknown>][] = [
      ["question_asked", { ...VALID.question_asked, lang: "fr" }],
      ["question_asked", { ...VALID.question_asked, isFirstQuestionInSession: "sim" }],
      ["answer_received", { ...VALID.answer_received, latencyMs: -1 }],
      ["answer_received", { ...VALID.answer_received, latencyMs: 12.5 }],
      ["answer_received", { ...VALID.answer_received, costUsd: -0.01 }],
      ["answer_received", { ...VALID.answer_received, outputTokens: -3 }],
      ["answer_feedback", { ...VALID.answer_feedback, value: "meh" }],
      ["answer_not_found_shown", { game: "exemplo" }],
    ];
    for (const [name, props] of bad) {
      const { client, sent } = fakeClient();
      expect(track(client, name, props as never), `${name} ${JSON.stringify(props)}`).toBe(false);
      expect(sent).toEqual([]);
    }
  });
});

describe("track nunca quebra o chat", () => {
  it("sem cliente (PostHog desligado) → false, sem erro", () => {
    expect(track(null, "byok_key_added", { provider: "anthropic" })).toBe(false);
  });

  it("cliente que lança erro → false, sem propagar", () => {
    const client: AnalyticsClient = {
      capture: vi.fn(() => {
        throw new Error("rede caiu");
      }),
    };
    expect(track(client, "byok_key_added", { provider: "anthropic" })).toBe(false);
    expect(client.capture).toHaveBeenCalledTimes(1);
  });
});

// Phase X, experiment 001: the three answer events may carry the variant, and only a known one.
describe("eventos de resposta · variante do experimento 001 (Fase X)", () => {
  it.each(["answer_received", "answer_feedback", "answer_not_found_shown"] as const)("%s aceita variant control ou short_first", (name) => {
    const { client, sent } = fakeClient();
    expect(track(client, name, { ...VALID[name], variant: "short_first" } as never)).toBe(true);
    expect(track(client, name, { ...VALID[name], variant: "control" } as never)).toBe(true);
    expect(sent.map((s) => s.properties.variant)).toEqual(["short_first", "control"]);
  });

  it.each(["answer_received", "answer_feedback", "answer_not_found_shown"] as const)("%s recusa variante desconhecida (não envia)", (name) => {
    const { client, sent } = fakeClient();
    expect(track(client, name, { ...VALID[name], variant: "longo" } as never)).toBe(false);
    expect(sent).toEqual([]);
  });
});

describe("chat_error · bloqueio do teste grátis (G5)", () => {
  const send = (props: Record<string, unknown>) => {
    const sent: unknown[] = [];
    const ok = track({ capture: (event, p) => void sent.push([event, p]) }, "chat_error", props as never);
    return { ok, sent };
  };
  it("leva o código do bloqueio", () => {
    const props = { kind: "generic", provider: "anthropic", freeBlock: "free_person_limit" };
    expect(send(props)).toEqual({ ok: true, sent: [["chat_error", props]] });
  });
  it("código desconhecido (texto livre) → o evento não sai", () => {
    expect(send({ kind: "generic", provider: "anthropic", freeBlock: "qualquer texto" })).toEqual({ ok: false, sent: [] });
  });
});
