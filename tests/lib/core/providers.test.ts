import { describe, expect, it } from "vitest";
import { LLM_PROVIDERS, isModelName, providerOfModel } from "@/lib/core/providers";

// Phase P: the model name says which provider runs it (claude-… Anthropic, gemini-… Google,
// gpt-… OpenAI). Same rule in the route and in the model picker.
describe("providerOfModel", () => {
  it("os três provedores, nesta ordem", () => {
    expect(LLM_PROVIDERS).toEqual(["anthropic", "google", "openai"]);
  });

  it.each([
    ["claude-haiku-5-5", "anthropic"],
    ["claude-3.7-x", "anthropic"],
    ["gemini-3.5-flash-lite", "google"],
    ["gemini-3.1-pro-preview", "google"],
    ["gemini-4-hydrogen", "google"],
    ["gpt-6-luna", "openai"],
    ["gpt-6.1-terra", "openai"],
  ] as const)("%s → %s", (model, provider) => {
    expect(providerOfModel(model)).toBe(provider);
    expect(isModelName(model)).toBe(true);
  });

  it.each([
    ["vazio", ""],
    ["provedor sem suporte", "llama-3-70b"],
    ["outro provedor", "mistral-large"],
    ["só o prefixo", "gemini-"],
    ["só o prefixo da OpenAI", "gpt-"],
    ["maiúscula", "Gemini-3.5-flash"],
    ["maiúscula depois do prefixo", "gpt-6-Luna"],
    ["texto antes", "models/gemini-3.5-flash"],
    ["espaço", "gpt 6"],
    ["barra", "gpt-6/../x"],
    ["começa com ponto", "gemini-.x"],
    ["começa com hífen", "gpt--x"],
    ["longo demais", `gemini-${"a".repeat(65)}`],
    ["o-series sem prefixo gpt", "o3-mini"],
  ])("recusa %s", (_n, model) => {
    expect(providerOfModel(model)).toBeUndefined();
    expect(isModelName(model)).toBe(false);
  });

  it("64 caracteres depois do prefixo ainda é aceito; 65 não", () => {
    expect(isModelName(`gpt-${"a".repeat(64)}`)).toBe(true);
    expect(isModelName(`gpt-${"a".repeat(65)}`)).toBe(false);
  });
});
