import { describe, expect, it } from "vitest";
import {
  DEFAULT_MODEL,
  DEFAULT_MODELS,
  MODEL_OPTIONS,
  PROVIDER_MODELS,
} from "@/lib/ui/models";
import { LLM_PROVIDERS, providerOfModel } from "@/lib/core/providers";

// Model picker (F10): with their own key the user picks any Claude model. The list shows
// Haiku, Sonnet and Opus with the approximate cost of a lookup question (F9 numbers,
// docs/LIMITES.md); a free field takes any other name.

describe("lista de modelos", () => {
  it("Haiku, Sonnet e Opus 5.5, nessa ordem, com o Haiku (padrão) primeiro", () => {
    expect(MODEL_OPTIONS.map((m) => m.id)).toEqual([
      "claude-haiku-5-5",
      "claude-sonnet-5-5",
      "claude-opus-5-5",
    ]);
    expect(MODEL_OPTIONS[0]!.id).toBe(DEFAULT_MODEL);
  });

  // Phase L: the cost is a number (US$ per question); the screen writes it in each language
  // (tests/components/settings/key-settings.test.tsx checks "0,001 por pergunta" / "0.001 per question").
  it("cada opção tem nome e custo aproximado por pergunta, em dólares", () => {
    expect(MODEL_OPTIONS.map((m) => [m.label, m.costUsd])).toEqual([
      ["Haiku 5.5", 0.001],
      ["Sonnet 5.5", 0.01],
      ["Opus 5.5", 0.02],
    ]);
  });

  it("todos os ids passam no formato que o servidor aceita", () => {
    expect(MODEL_OPTIONS).toHaveLength(3);
    for (const m of MODEL_OPTIONS) expect(providerOfModel(m.id)).toBe("anthropic");
  });
});

// Phase P: each provider has its own list and default. The Anthropic list is MODEL_OPTIONS
// (unchanged). Gemini and OpenAI costs are estimates from the price table (PLANO.md, Phase P)
// until the evals measure them.
describe("modelos por provedor (Fase P)", () => {
  it("a lista da Anthropic é a de antes", () => {
    expect(PROVIDER_MODELS.anthropic).toBe(MODEL_OPTIONS);
  });

  it("Gemini: os quatro modelos escolhidos, do mais barato ao mais caro, com o custo", () => {
    expect(PROVIDER_MODELS.google.map((m) => [m.id, m.label, m.costUsd])).toEqual([
      ["gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite", 0.003],
      ["gemini-3.8-flash", "Gemini 3.8 Flash", 0.006],
      ["gemini-4-hydrogen", "Gemini 4 Hydrogen", 0.008],
      ["gemini-3.1-pro-preview", "Gemini 3.1 Pro (preview)", 0.017],
    ]);
  });

  it("OpenAI: os dois modelos escolhidos, com o custo", () => {
    expect(PROVIDER_MODELS.openai.map((m) => [m.id, m.label, m.costUsd])).toEqual([
      ["gpt-6-luna", "GPT-6 Luna", 0.0008],
      ["gpt-6.1-terra", "GPT-6.1 Terra", 0.005],
    ]);
  });

  it("todo modelo da lista é do provedor dela (o servidor descobre o provedor pelo nome)", () => {
    for (const p of LLM_PROVIDERS) {
      for (const m of PROVIDER_MODELS[p]) expect(providerOfModel(m.id)).toBe(p);
    }
  });

  it("padrão de cada provedor = o primeiro da lista dele", () => {
    expect(DEFAULT_MODELS).toEqual({
      anthropic: "claude-haiku-5-5",
      google: "gemini-3.5-flash-lite",
      openai: "gpt-6-luna",
    });
    for (const p of LLM_PROVIDERS) expect(PROVIDER_MODELS[p][0]!.id).toBe(DEFAULT_MODELS[p]);
    expect(DEFAULT_MODELS.anthropic).toBe(DEFAULT_MODEL);
  });
});

describe("formato do nome do modelo Claude (o mesmo da rota)", () => {
  it.each(["claude-haiku-5-5", "claude-3-5-sonnet-20241022", "claude-x.1"])("aceita %s", (name) => {
    expect(providerOfModel(name)).toBe("anthropic");
  });

  it.each([
    ["vazio", ""],
    ["outro provedor", "gpt-5"],
    ["maiúscula", "claude-Opus"],
    ["espaço", "claude opus"],
    ["só o prefixo", "claude-"],
    ["texto antes", "x-claude-opus"],
    ["começa com ponto", "claude-.x"],
    ["começa com hífen", "claude--x"],
    ["longo demais", `claude-${"a".repeat(65)}`],
  ])("recusa %s", (_name, value) => {
    // "gpt-5" is valid since Phase P (OpenAI), so the check is only that it is not a Claude model.
    expect(providerOfModel(value)).not.toBe("anthropic");
  });
});
