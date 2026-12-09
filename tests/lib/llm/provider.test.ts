import { describe, expect, it } from "vitest";
import type { LanguageModelV2 } from "@ai-sdk/provider";
import {
  cacheableSystemMessage,
  generationProviderOptions,
  getLanguageModel,
} from "@/lib/llm/provider";
import type { Config } from "@/lib/core/types";
import { modelsOf } from "@/lib/core/models";

const LLM: Config["llm"] = { provider: "anthropic", model: "claude-haiku-5-5", maxOutputTokens: 100 };

// Phase P: the adapter picks the SDK from the model name, with the request's key.
describe("getLanguageModel", () => {
  it.each([
    ["claude-haiku-5-5", "anthropic.messages"],
    ["gemini-3.5-flash-lite", "google.generative-ai"],
    ["gpt-6-luna", "openai.responses"],
  ])("%s → provedor %s, com o mesmo id de modelo", (model, provider) => {
    const m = getLanguageModel(LLM, "chave-de-teste", model) as LanguageModelV2;
    expect(m.provider).toBe(provider);
    expect(m.modelId).toBe(model);
  });

  it("nome sem provedor reconhecido usa o provedor da configuração", () => {
    const m = getLanguageModel({ ...LLM, provider: "google" }, "k", "modelo-x") as LanguageModelV2;
    expect(m.provider).toBe("google.generative-ai");
  });
});

describe("cacheableSystemMessage", () => {
  it("anthropic marca o bloco do manual com cache explícito", () => {
    expect(cacheableSystemMessage("M", "anthropic")).toEqual({
      role: "system",
      content: "M",
      providerOptions: { anthropic: { cacheControl: { type: "ephemeral" } } },
    });
  });

  it.each(["google", "openai"] as const)("%s: cache automático, nenhuma marcação", (provider) => {
    expect(cacheableSystemMessage("M", provider)).toEqual({ role: "system", content: "M" });
  });
});

describe("generationProviderOptions · effort por provedor", () => {
  it.each(["low", "medium", "high", "xhigh", "max"] as const)("anthropic %s → effort", (effort) => {
    expect(generationProviderOptions({ provider: "anthropic", effort })).toEqual({ anthropic: { effort } });
  });

  it.each(["low", "medium", "high", "xhigh", "max"] as const)("openai %s → reasoningEffort", (effort) => {
    expect(generationProviderOptions({ provider: "openai", effort })).toEqual({
      openai: { reasoningEffort: effort },
    });
  });

  it.each([
    ["low", "low"],
    ["medium", "medium"],
    ["high", "high"],
    ["xhigh", "high"],
    ["max", "high"],
  ] as const)("google %s → thinkingLevel %s (o Gemini vai só até high)", (effort, level) => {
    expect(generationProviderOptions({ provider: "google", effort })).toEqual({
      google: { thinkingConfig: { thinkingLevel: level } },
    });
  });

  it.each(["anthropic", "google", "openai"] as const)("%s sem effort → nada (padrão do modelo)", (provider) => {
    expect(generationProviderOptions({ provider })).toBeUndefined();
  });
});

// Per OpenAI's model pages (checked 2026-12-09), gpt-6-luna and gpt-6.1-terra accept
// reasoning.effort low/medium/high/xhigh/max, and so does @ai-sdk/openai for gpt-6 or later. So no
// translation table is needed: xhigh and max go through as they are. If an older OpenAI model that
// rejects them (gpt-5.x) ever enters the catalog, this test fails and a table like Gemini's is due.
describe("generationProviderOptions · effort nos modelos OpenAI do catálogo", () => {
  const openaiModels = modelsOf("openai").map((m) => m.id);

  it("o catálogo tem os dois modelos OpenAI conferidos", () => {
    expect(openaiModels).toEqual(["gpt-6-luna", "gpt-6.1-terra"]);
  });

  it.each(openaiModels)("%s recebe xhigh e max sem tradução", (id) => {
    expect(id).toMatch(/^gpt-6/);
    for (const effort of ["xhigh", "max"] as const) {
      expect(generationProviderOptions({ provider: "openai", effort })).toEqual({
        openai: { reasoningEffort: effort },
      });
    }
  });
});
