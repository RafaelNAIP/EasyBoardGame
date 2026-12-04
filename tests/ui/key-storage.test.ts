import { describe, expect, it } from "vitest";
import {
  forgetApiKey,
  loadApiKey,
  loadModel,
  maskKey,
  saveApiKey,
  saveModel,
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
    expect(loadApiKey(s)).toBeNull();
    expect(saveApiKey(KEY, s)).toBe(true);
    expect(loadApiKey(s)).toBe(KEY);
    forgetApiKey(s);
    expect(loadApiKey(s)).toBeNull();
    expect(s.data.size).toBe(0);
  });

  it("salva sem os espaços das pontas (colar costuma trazer espaço ou quebra de linha)", () => {
    const s = new MemoryStore();
    saveApiKey(`  ${KEY}\n`, s);
    expect(loadApiKey(s)).toBe(KEY);
    expect(s.getItem("ebg.anthropicKey")).toBe(KEY);
  });

  it("chave vazia ou só espaços não é salva e não apaga a que já existe", () => {
    const s = new MemoryStore();
    saveApiKey(KEY, s);
    expect(saveApiKey("   ", s)).toBe(false);
    expect(loadApiKey(s)).toBe(KEY);
  });

  it("valor salvo vazio conta como sem chave", () => {
    const s = new MemoryStore();
    s.setItem("ebg.anthropicKey", "  ");
    expect(loadApiKey(s)).toBeNull();
  });

  it("guarda a chave e o modelo em entradas próprias do EasyBoardGame", () => {
    const s = new MemoryStore();
    saveApiKey(KEY, s);
    saveModel("claude-opus-5-5", s);
    expect(Object.fromEntries(s.data)).toEqual({
      "ebg.anthropicKey": KEY,
      "ebg.model": "claude-opus-5-5",
    });
  });

  it("navegador sem armazenamento (null): nada quebra", () => {
    expect(loadApiKey(null)).toBeNull();
    expect(saveApiKey(KEY, null)).toBe(false);
    expect(() => forgetApiKey(null)).not.toThrow();
    expect(loadModel(null)).toBe(DEFAULT_MODEL);
    expect(saveModel("claude-opus-5-5", null)).toBe(false);
  });

  it("armazenamento que lança erro (modo privado, dados bloqueados): nada quebra", () => {
    expect(loadApiKey(throwing)).toBeNull();
    expect(saveApiKey(KEY, throwing)).toBe(false);
    expect(() => forgetApiKey(throwing)).not.toThrow();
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

  it("nome fora do formato Claude não é salvo", () => {
    const s = new MemoryStore();
    saveModel("claude-opus-5-5", s);
    expect(saveModel("gpt-5", s)).toBe(false);
    expect(saveModel("", s)).toBe(false);
    expect(loadModel(s)).toBe("claude-opus-5-5");
  });

  it("valor salvo inválido (editado à mão) → volta ao padrão", () => {
    const s = new MemoryStore();
    s.setItem("ebg.model", "Claude Opus");
    expect(loadModel(s)).toBe(DEFAULT_MODEL);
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
