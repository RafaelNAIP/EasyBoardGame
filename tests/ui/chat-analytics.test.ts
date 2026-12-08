import { beforeEach, describe, expect, it } from "vitest";
import { NOT_FOUND_ANSWERS } from "@/lib/core/prompt";
import { answerEvents, feedbackProps, nextQuestionIsFirst, resetQuestionCount } from "@/lib/ui/chat-analytics";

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

// Phase X, experiment 001: the server says the answer style; the page copies it as `variant`.
describe("variante do experimento 001 nos eventos (Fase X)", () => {
  it("answerStyle do servidor vira variant em answer_received e answer_not_found_shown", () => {
    const metadata = { ...METRICS, answerStyle: "short_first" };
    expect(answerEvents("exemplo", { text: `${NOT_FOUND_ANSWERS["pt-BR"]}.`, metadata })).toEqual([
      ["answer_received", { game: "exemplo", ...METRICS, variant: "short_first" }],
      ["answer_not_found_shown", { game: "exemplo", lang: "pt-BR", variant: "short_first" }],
    ]);
  });

  it("answerStyle desconhecido não vira variant (o evento sai sem ela)", () => {
    expect(answerEvents("exemplo", { text: "ok", metadata: { ...METRICS, answerStyle: "longo" } })).toEqual([
      ["answer_received", { game: "exemplo", ...METRICS }],
    ]);
  });
});

describe("feedbackProps", () => {
  it("modelo e variante vêm da resposta avaliada", () => {
    expect(feedbackProps("exemplo", { model: "claude-opus-5-5", answerStyle: "short_first" }, "claude-haiku-5-5", "up")).toEqual({
      game: "exemplo",
      model: "claude-opus-5-5",
      value: "up",
      variant: "short_first",
    });
  });

  it("sem métricas na resposta: o modelo escolhido na tela, sem variante", () => {
    expect(feedbackProps("exemplo", undefined, "claude-haiku-5-5", "down")).toEqual({
      game: "exemplo",
      model: "claude-haiku-5-5",
      value: "down",
    });
  });
});
