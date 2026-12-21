import { describe, expect, it } from "vitest";
import type { TextStreamPart, ToolSet } from "ai";
import { answerMetadata, type AnswerContext } from "@/lib/server/chat-metrics";
import { posthogGenerationEvent, type GenerationRecord } from "@/lib/server/llm-telemetry";

// Phase G2: the measurement tells a free answer from one on the person's own key, with numbers
// only (never person, IP, cookie or text), and the screen gets the questions that are left.

const CTX: AnswerContext = { model: "claude-haiku-5-5", provider: "anthropic", retrievalMode: "full_context", answerStyle: "control" };
const finish = { type: "finish", finishReason: "stop", totalUsage: { inputTokens: 10, outputTokens: 5, totalTokens: 15 } } as unknown as TextStreamPart<ToolSet>;

describe("answerMetadata · grátis", () => {
  it("resposta do grátis leva `free` com as perguntas que restam", () => {
    const m = answerMetadata({ ...CTX, free: { questionsLeft: 3 } }, () => 5)({ part: finish });
    expect(m?.free).toEqual({ questionsLeft: 3 });
    expect(m).toMatchObject({ model: "claude-haiku-5-5", retrievalMode: "full_context", outputTokens: 5 });
  });

  it("0 perguntas restantes continua presente (não some como se fosse chave própria)", () => {
    expect(answerMetadata({ ...CTX, free: { questionsLeft: 0 } }, () => 5)({ part: finish })?.free).toEqual({ questionsLeft: 0 });
  });

  it("chave própria: o metadata não ganha campo nenhum", () => {
    const m = answerMetadata(CTX, () => 5)({ part: finish });
    expect(m).not.toHaveProperty("free");
  });
});

const RECORD: GenerationRecord = {
  traceId: "7c1d2e3f-0000-4000-8000-000000000001",
  gameId: "azul",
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

describe("posthogGenerationEvent · grátis", () => {
  it("resposta do grátis → propriedade free_tier: true", () => {
    expect(posthogGenerationEvent({ ...RECORD, free: true }, "anon_x").properties.free_tier).toBe(true);
  });

  it("chave própria → a propriedade nem existe", () => {
    expect(posthogGenerationEvent(RECORD, "anon_x").properties).not.toHaveProperty("free_tier");
  });
});

describe("posthogGenerationEvent · uso do grátis (G5)", () => {
  it("grupo, perguntas que restam e % do mês viram propriedades (0 continua presente)", () => {
    const p = posthogGenerationEvent({ ...RECORD, free: true, freeUse: { group: "open", questionsLeft: 0, monthPercent: 0 } }, "anon_x").properties;
    expect(p).toMatchObject({ free_group: "open", free_questions_left: 0, free_month_percent: 0 });
  });

  it("os números saem como vieram, também com convite", () => {
    const p = posthogGenerationEvent({ ...RECORD, free: true, freeUse: { group: "invite", questionsLeft: 14, monthPercent: 80.3 } }, "anon_x").properties;
    expect(p).toMatchObject({ free_group: "invite", free_questions_left: 14, free_month_percent: 80.3 });
  });

  it("chave própria: nenhuma das três existe", () => {
    const p = posthogGenerationEvent(RECORD, "anon_x").properties;
    for (const name of ["free_group", "free_questions_left", "free_month_percent"]) expect(p).not.toHaveProperty(name);
  });
});
