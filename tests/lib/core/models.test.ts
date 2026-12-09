import { describe, expect, it } from "vitest";
import { DEFAULT_MODEL, MODEL_CATALOG, modelsOf } from "@/lib/core/models";
import { MODEL_PRICES } from "@/lib/core/pricing";
import { DEFAULT_MODELS, PROVIDER_MODELS } from "@/lib/ui/models";
import { LLM_PROVIDERS, providerOfModel } from "@/lib/core/providers";
import { parseEnv } from "@/lib/env";

// One catalog of models (provider, label, price, hand-measured cost per question) that the
// screen (lib/ui/models.ts), the server (pricing, env default) and the evals read from.
// These tests are what makes "add a model in one place" safe: nothing can be shown without a
// price, nor priced without being shown.

describe("catálogo de modelos", () => {
  it("todo modelo mostrado na tela tem preço", () => {
    const shown = LLM_PROVIDERS.flatMap((p) => PROVIDER_MODELS[p].map((m) => m.id));
    expect(shown.length).toBeGreaterThan(0);
    for (const id of shown) expect(Object.keys(MODEL_PRICES), id).toContain(id);
  });

  it("todo modelo com preço é mostrado na tela", () => {
    const shown = LLM_PROVIDERS.flatMap((p) => PROVIDER_MODELS[p].map((m) => m.id));
    expect([...shown].sort()).toEqual(Object.keys(MODEL_PRICES).sort());
  });

  it("ids sem repetição", () => {
    const ids = MODEL_CATALOG.map((m) => m.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("cada modelo casa com o formato do provedor declarado nele", () => {
    for (const m of MODEL_CATALOG) expect(providerOfModel(m.id), m.id).toBe(m.provider);
  });

  it("os três provedores têm ao menos um modelo, do mais barato ao mais caro", () => {
    for (const p of LLM_PROVIDERS) {
      const costs = modelsOf(p).map((m) => m.estimatedCostUsd);
      expect(costs.length, p).toBeGreaterThan(0);
      expect(costs, p).toEqual([...costs].sort((a, b) => a - b));
    }
  });

  it("preços e custos são números positivos", () => {
    for (const m of MODEL_CATALOG) {
      expect(m.estimatedCostUsd, m.id).toBeGreaterThan(0);
      for (const v of Object.values(m.price)) expect(v, m.id).toBeGreaterThan(0);
    }
  });

  it("escrever no cache custa 1,25× a entrada na Anthropic e a entrada simples nos outros", () => {
    for (const m of MODEL_CATALOG) {
      const factor = m.provider === "anthropic" ? 1.25 : 1;
      expect(m.price.cacheWrite, m.id).toBeCloseTo(m.price.input * factor, 10);
    }
  });

  it("a tela usa o rótulo e o custo medido do catálogo", () => {
    for (const p of LLM_PROVIDERS) {
      expect(PROVIDER_MODELS[p].map((m) => [m.id, m.label, m.costUsd])).toEqual(
        modelsOf(p).map((m) => [m.id, m.label, m.estimatedCostUsd]),
      );
    }
  });

  it("o preço de cada modelo é o do catálogo", () => {
    for (const m of MODEL_CATALOG) expect(MODEL_PRICES[m.id], m.id).toEqual(m.price);
  });
});

describe("modelo padrão", () => {
  it("é o Haiku 5.5, da Anthropic, e está no catálogo", () => {
    expect(DEFAULT_MODEL).toBe("claude-haiku-5-5");
    expect(MODEL_CATALOG.find((m) => m.id === DEFAULT_MODEL)?.provider).toBe("anthropic");
  });

  it("o padrão do servidor (env) é o mesmo da tela", () => {
    expect(parseEnv({}).LLM_MODEL).toBe(DEFAULT_MODEL);
    expect(DEFAULT_MODELS.anthropic).toBe(DEFAULT_MODEL);
  });

  it("o padrão de cada provedor é o primeiro modelo dele no catálogo", () => {
    for (const p of LLM_PROVIDERS) expect(DEFAULT_MODELS[p]).toBe(modelsOf(p)[0]!.id);
  });
});
