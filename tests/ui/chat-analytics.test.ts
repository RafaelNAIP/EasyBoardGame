import { beforeEach, describe, expect, it } from "vitest";
import { NOT_FOUND_ANSWERS } from "@/lib/core/prompt";
import { answerEvents, nextQuestionIsFirst, resetQuestionCount } from "@/lib/ui/chat-analytics";

// Phase M: which events a finished answer produces. The numbers come from the server (metadata
// of the stream's "finish"); the page only adds the game and checks for the "not found" phrase.
const METRICS = {
  model: "claude-haiku-5-5",
  provider: "anthropic",
  latencyMs: 1830,
  outputTokens: 412,
  costUsd: 0.00061,
  cacheHit: true,
};

describe("answerEvents", () => {
  it("resposta comum → só answer_received, com o jogo e as métricas do servidor", () => {
    expect(answerEvents("6-siege", { text: "Vence quem tiver mais pontos.", metadata: METRICS })).toEqual([
      ["answer_received", { game: "6-siege", ...METRICS }],
    ]);
  });

  it("resposta \"não encontrei\" → answer_received e answer_not_found_shown no idioma da frase", () => {
    expect(answerEvents("exemplo", { text: `${NOT_FOUND_ANSWERS.en}.`, metadata: METRICS })).toEqual([
      ["answer_received", { game: "exemplo", ...METRICS }],
      ["answer_not_found_shown", { game: "exemplo", lang: "en" }],
    ]);
  });

  it("sem métricas (resposta interrompida ou com erro) → nenhum evento", () => {
    expect(answerEvents("exemplo", { text: NOT_FOUND_ANSWERS["pt-BR"], metadata: undefined })).toEqual([]);
    expect(answerEvents("exemplo", { text: "ok", metadata: { model: "claude-haiku-5-5" } })).toEqual([]);
  });

  it("métricas com campo a mais não passam adiante o campo (só os do evento)", () => {
    const [[, props]] = answerEvents("exemplo", { text: "ok", metadata: { ...METRICS, extra: "x" } }) as [
      [string, Record<string, unknown>],
    ];
    expect(props).not.toHaveProperty("extra");
  });
});

describe("primeira pergunta da sessão", () => {
  beforeEach(() => resetQuestionCount());

  it("a primeira é true; as seguintes, false (vale para todos os jogos da mesma visita)", () => {
    expect(nextQuestionIsFirst()).toBe(true);
    expect(nextQuestionIsFirst()).toBe(false);
    expect(nextQuestionIsFirst()).toBe(false);
  });
});
