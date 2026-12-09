import { describe, expect, it } from "vitest";
import { streamText, type LanguageModel } from "ai";
import { parseEnv } from "@/lib/env";
import { buildContainer } from "@/lib/server/container";
import { parseCitations } from "@/lib/ui/citations";

// Phase 7.5: the container is the only place that picks the model. E2E_FAKE_LLM=1 → a fake model
// that streams a canned answer with a page citation (Playwright E2E, no tokens). Otherwise the
// real provider, chosen by the model name.

/** Provider id and model id of a model object (the SDK's own fields). */
function idOf(model: LanguageModel) {
  if (typeof model === "string") return { provider: "gateway", modelId: model };
  return { provider: model.provider, modelId: model.modelId };
}

describe("buildContainer · modelFor", () => {
  it("sem a flag: o provedor de verdade, escolhido pelo nome do modelo", () => {
    const c = buildContainer(parseEnv({}));
    expect(idOf(c.modelFor("sk-ant-x", "claude-haiku-5-5"))).toEqual({
      provider: "anthropic.messages",
      modelId: "claude-haiku-5-5",
    });
    expect(idOf(c.modelFor("AIza-x", "gemini-3-flash")).provider).toBe("google.generative-ai");
  });

  it("E2E_FAKE_LLM=0: também o provedor de verdade", () => {
    const c = buildContainer(parseEnv({ E2E_FAKE_LLM: "0" }));
    expect(idOf(c.modelFor("sk-ant-x", "claude-haiku-5-5")).provider).toBe("anthropic.messages");
  });

  it("E2E_FAKE_LLM=1: modelo falso, em vários pedaços, com citação de página", async () => {
    const c = buildContainer(parseEnv({ E2E_FAKE_LLM: "1" }));
    const model = c.modelFor("qualquer-chave", "claude-haiku-5-5");
    expect(idOf(model).provider).toBe("e2e-fake");

    const result = streamText({ model, prompt: "Quantas moedas cada jogador recebe?" });
    const deltas: string[] = [];
    for await (const delta of result.textStream) deltas.push(delta);
    const text = deltas.join("");

    // Streaming: the answer arrives in several pieces, not all at once.
    expect(deltas.length).toBeGreaterThan(3);
    const citations = parseCitations(text).filter((s) => s.type === "citation");
    expect(citations).toEqual([
      { type: "citation", source: "2. Preparação (p. 2)", label: "§2 · p. 2" },
    ]);
    expect((await result.usage).outputTokens).toBeGreaterThan(0);
  });
});

describe("buildContainer · questionLimiter (E2E_QUESTION_LIMIT, Phase 12)", () => {
  it("sem a variável: sem limite", () => {
    expect(buildContainer(parseEnv({})).questionLimiter).toBeUndefined();
  });

  it("com a variável: libera N perguntas por IP e bloqueia a seguinte", async () => {
    const limiter = buildContainer(parseEnv({ E2E_QUESTION_LIMIT: "2" })).questionLimiter!;
    const results = [];
    for (let i = 0; i < 3; i++) results.push((await limiter.hit("203.0.113.7")).allowed);
    expect(results).toEqual([true, true, false]);
  });
});
