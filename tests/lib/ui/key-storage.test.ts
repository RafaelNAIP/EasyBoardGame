import { describe, expect, it } from "vitest";
import {
  forgetProviderKey,
  loadModel,
  loadProviderKey,
  maskKey,
  saveModel,
  saveProviderKey,
  type KeyValueStore,
} from "@/lib/ui/key-storage";
import { DEFAULT_MODEL } from "@/lib/ui/models";

// F10 · bring your own key: the key lives only in this browser (localStorage).
// Storage can be missing or throw (private mode, blocked site data), so every
// access must fail softly instead of breaking the chat.

class MemoryStore implements KeyValueStore {
  data = new Map<string, string>();
  getItem(k: string) {
    return this.data.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.data.set(k, v);
  }
  removeItem(k: string) {
    this.data.delete(k);
  }
}

const throwing: KeyValueStore = {
  getItem: () => {
    throw new Error("SecurityError");
  },
  setItem: () => {
    throw new Error("QuotaExceededError");
  },
  removeItem: () => {
    throw new Error("SecurityError");
  },
};

const KEY = "sk-ant-api03-abcdefghijklmnop-wxyz";

describe("chave da Anthropic no navegador", () => {
  it("salva, lê de volta e esquece", () => {
    const s = new MemoryStore();
    expect(loadProviderKey("anthropic", s)).toBeNull();
    expect(saveProviderKey("anthropic", KEY, s)).toBe(true);
    expect(loadProviderKey("anthropic", s)).toBe(KEY);
    forgetProviderKey("anthropic", s);
    expect(loadProviderKey("anthropic", s)).toBeNull();
    expect(s.data.size).toBe(0);
  });

  it("salva sem os espaços das pontas (colar costuma trazer espaço ou quebra de linha)", () => {
    const s = new MemoryStore();
    saveProviderKey("anthropic", `  ${KEY}\n`, s);
    expect(loadProviderKey("anthropic", s)).toBe(KEY);
    expect(s.getItem("ebg.anthropicKey")).toBe(KEY);
  });

  it("chave vazia ou só espaços não é salva e não apaga a que já existe", () => {
    const s = new MemoryStore();
    saveProviderKey("anthropic", KEY, s);
    expect(saveProviderKey("anthropic", "   ", s)).toBe(false);
    expect(loadProviderKey("anthropic", s)).toBe(KEY);
  });

  it("valor salvo vazio conta como sem chave", () => {
    const s = new MemoryStore();
    s.setItem("ebg.anthropicKey", "  ");
    expect(loadProviderKey("anthropic", s)).toBeNull();
  });

  it("guarda a chave e o modelo em entradas próprias do EasyBoardGame", () => {
    const s = new MemoryStore();
    saveProviderKey("anthropic", KEY, s);
    saveModel("claude-opus-5-5", s);
    expect(Object.fromEntries(s.data)).toEqual({
      "ebg.anthropicKey": KEY,
      "ebg.model": "claude-opus-5-5",
    });
  });

  it("navegador sem armazenamento (null): nada quebra", () => {
    expect(loadProviderKey("anthropic", null)).toBeNull();
    expect(saveProviderKey("anthropic", KEY, null)).toBe(false);
    expect(() => forgetProviderKey("anthropic", null)).not.toThrow();
    expect(loadModel(null)).toBe(DEFAULT_MODEL);
    expect(saveModel("claude-opus-5-5", null)).toBe(false);
  });

  it("armazenamento que lança erro (modo privado, dados bloqueados): nada quebra", () => {
    expect(loadProviderKey("anthropic", throwing)).toBeNull();
    expect(saveProviderKey("anthropic", KEY, throwing)).toBe(false);
    expect(() => forgetProviderKey("anthropic", throwing)).not.toThrow();
    expect(loadModel(throwing)).toBe(DEFAULT_MODEL);
    expect(saveModel("claude-opus-5-5", throwing)).toBe(false);
  });
});

describe("modelo escolhido no navegador", () => {
  it("sem escolha salva → o modelo padrão (Haiku 5.5)", () => {
    expect(DEFAULT_MODEL).toBe("claude-haiku-5-5");
    expect(loadModel(new MemoryStore())).toBe(DEFAULT_MODEL);
  });

  it("salva e lê de volta, sem espaços nas pontas", () => {
    const s = new MemoryStore();
    expect(saveModel(" claude-sonnet-5-5 ", s)).toBe(true);
    expect(loadModel(s)).toBe("claude-sonnet-5-5");
    expect(s.getItem("ebg.model")).toBe("claude-sonnet-5-5");
  });

  // Phase P: gpt-* became valid, so the invalid example is now llama-3-70b (approved by the user).
  it("nome fora dos formatos aceitos não é salvo", () => {
    const s = new MemoryStore();
    saveModel("claude-opus-5-5", s);
    expect(saveModel("llama-3-70b", s)).toBe(false);
    expect(saveModel("", s)).toBe(false);
    expect(loadModel(s)).toBe("claude-opus-5-5");
  });

  it("valor salvo inválido (editado à mão) → volta ao padrão", () => {
    const s = new MemoryStore();
    s.setItem("ebg.model", "Claude Opus");
    expect(loadModel(s)).toBe(DEFAULT_MODEL);
  });
});

// Phase P: one key per provider, each in its own entry (the Anthropic one is the same entry as
// before Phase P, so keys saved back then keep working).
describe("uma chave por provedor (Fase P)", () => {
  const GOOGLE = "AIzaSyExemploFicticio-0000000000000";
  const OPENAI = "sk-proj-exemplo-ficticio-000000000000";

  it("cada provedor tem a sua entrada; a da Anthropic é a mesma de antes", () => {
    const s = new MemoryStore();
    expect(saveProviderKey("anthropic", KEY, s)).toBe(true);
    expect(saveProviderKey("google", GOOGLE, s)).toBe(true);
    expect(saveProviderKey("openai", OPENAI, s)).toBe(true);
    expect(Object.fromEntries(s.data)).toEqual({
      "ebg.anthropicKey": KEY,
      "ebg.googleKey": GOOGLE,
      "ebg.openaiKey": OPENAI,
    });
    expect(loadProviderKey("anthropic", s)).toBe(KEY);
    expect(loadProviderKey("google", s)).toBe(GOOGLE);
    expect(loadProviderKey("openai", s)).toBe(OPENAI);
  });

  it("esquecer a chave de um provedor não apaga a dos outros", () => {
    const s = new MemoryStore();
    saveProviderKey("anthropic", KEY, s);
    saveProviderKey("google", GOOGLE, s);
    saveProviderKey("openai", OPENAI, s);
    forgetProviderKey("google", s);
    expect(loadProviderKey("google", s)).toBeNull();
    expect(loadProviderKey("anthropic", s)).toBe(KEY);
    expect(loadProviderKey("openai", s)).toBe(OPENAI);
  });

  it("salva sem espaços nas pontas; vazia não é salva nem apaga a que existe", () => {
    const s = new MemoryStore();
    saveProviderKey("openai", `  ${OPENAI}\n`, s);
    expect(s.getItem("ebg.openaiKey")).toBe(OPENAI);
    expect(saveProviderKey("openai", "  ", s)).toBe(false);
    expect(loadProviderKey("openai", s)).toBe(OPENAI);
  });

  it("sem armazenamento ou com armazenamento que lança erro: nada quebra", () => {
    for (const store of [null, throwing]) {
      expect(loadProviderKey("google", store)).toBeNull();
      expect(saveProviderKey("google", GOOGLE, store)).toBe(false);
      expect(() => forgetProviderKey("google", store)).not.toThrow();
    }
  });

  it("o modelo salvo pode ser do Gemini ou da OpenAI", () => {
    const s = new MemoryStore();
    expect(saveModel("gemini-3.8-flash", s)).toBe(true);
    expect(loadModel(s)).toBe("gemini-3.8-flash");
    expect(saveModel(" gpt-6.1-terra ", s)).toBe(true);
    expect(loadModel(s)).toBe("gpt-6.1-terra");
  });
});

// D7 (refactoring phase 1): "Forget key" must wipe the key of every provider, leaving no entry behind.
describe("esquecer a chave de cada provedor", () => {
  const KEYS = {
    anthropic: { key: KEY, entry: "ebg.anthropicKey" },
    google: { key: "AIzaSyExemploFicticio-0000000000000", entry: "ebg.googleKey" },
    openai: { key: "sk-proj-exemplo-ficticio-000000000000", entry: "ebg.openaiKey" },
  } as const;

  it.each(Object.entries(KEYS))("%s: salva, esquece, e a entrada some do armazenamento", (provider, { key, entry }) => {
    const s = new MemoryStore();
    expect(saveProviderKey(provider as keyof typeof KEYS, key, s)).toBe(true);
    expect(s.getItem(entry)).toBe(key);
    forgetProviderKey(provider as keyof typeof KEYS, s);
    expect(s.data.has(entry)).toBe(false);
    expect(s.data.size).toBe(0);
    expect(loadProviderKey(provider as keyof typeof KEYS, s)).toBeNull();
  });
});

describe("maskKey", () => {
  it("mostra só o começo e os 4 últimos caracteres", () => {
    expect(maskKey(KEY)).toBe("sk-ant-…wxyz");
  });

  it("nunca mostra o meio da chave", () => {
    const masked = maskKey(KEY);
    expect(masked).not.toContain("abcdefghijklmnop");
    expect(masked.length).toBeLessThan(KEY.length);
  });

  // Real keys have ~100 characters. Below 20, prefix + last 4 would reveal most of the key.
  it("chave com menos de 20 caracteres → só pontos", () => {
    expect(maskKey("abc123")).toBe("••••");
    expect(maskKey("sk-ant-123456789-abc")).toBe("sk-ant-…-abc"); // 20
    expect(maskKey("sk-ant-12345678-abc")).toBe("••••"); // 19
  });
});
