import { describe, expect, it } from "vitest";
import { FREE_INPUT_SLACK_TOKENS, FREE_MAX_HISTORY_CHARS, FREE_MAX_OUTPUT_TOKENS } from "@/lib/core/limits";
import { FREE_MODEL, freeHistory, freeInputTokens, freeWorstCase, historyBytes } from "@/lib/core/free-input";
import { MAX_FREE_INPUT_TOKENS, worstCaseMicros } from "@/lib/core/micro-usd";

// Phase G2: what the free tier lets into the model. The history comes from the browser, so it is
// untrusted: only text parts count, and the total is capped. The worst-case cost is computed with
// pessimistic token counts (2 characters per token for our own text, 1 token per byte for the
// browser's).

type Msg = { id: string; role: "user" | "assistant"; parts: unknown[] };
const text = (role: Msg["role"], id: string, t: string): Msg => ({ id, role, parts: [{ type: "text", text: t }] });

describe("limites do grátis", () => {
  it("valem os números do plano", () => {
    expect(FREE_MAX_OUTPUT_TOKENS).toBe(6000);
    expect(FREE_MAX_HISTORY_CHARS).toBe(12_000);
    expect(FREE_MODEL).toBe("claude-haiku-5-5");
  });
});

describe("freeHistory · só texto", () => {
  it("descarta arquivo, imagem, raciocínio e ferramenta; fica só o texto", () => {
    const forged: Msg = {
      id: "u1",
      role: "user",
      parts: [
        { type: "file", mediaType: "application/pdf", url: "data:application/pdf;base64,AAAA" },
        { type: "text", text: "Como vence?" },
        { type: "reasoning", text: "pensando" },
        { type: "tool-x", toolCallId: "1", state: "output-available", output: "x".repeat(5000) },
        { type: "source-url", sourceId: "s", url: "https://x.example" },
      ],
    };
    expect(freeHistory([forged])).toEqual([{ id: "u1", role: "user", parts: [{ type: "text", text: "Como vence?" }] }]);
  });

  it("mensagem que fica sem nenhum texto some do histórico", () => {
    const onlyFile: Msg = { id: "a1", role: "assistant", parts: [{ type: "file", mediaType: "image/png", url: "data:x" }] };
    expect(freeHistory([text("user", "u1", "oi"), onlyFile, text("user", "u2", "e agora?")]).map((m) => m.id)).toEqual(["u1", "u2"]);
  });

  it("parte 'text' sem texto de verdade (número, nulo) não passa", () => {
    const odd: Msg = { id: "u1", role: "user", parts: [{ type: "text", text: 42 }, { type: "text" }, { type: "text", text: "ok" }] };
    expect(freeHistory([odd])).toEqual([{ id: "u1", role: "user", parts: [{ type: "text", text: "ok" }] }]);
  });

  it("não deixa passar metadados extras da parte (só type e text)", () => {
    const m: Msg = { id: "u1", role: "user", parts: [{ type: "text", text: "oi", providerMetadata: { x: 1 } }] };
    expect(freeHistory([m])[0]!.parts).toEqual([{ type: "text", text: "oi" }]);
  });
});

describe("freeHistory · até 12.000 caracteres", () => {
  it("cabe exatamente no limite → nada sai", () => {
    const msgs = [text("user", "u1", "a".repeat(2000)), text("assistant", "a1", "b".repeat(8000)), text("user", "u2", "c".repeat(2000))];
    expect(freeHistory(msgs).map((m) => m.id)).toEqual(["u1", "a1", "u2"]);
  });

  it("1 caractere acima do limite → sai a mais antiga, e o histórico recomeça numa pergunta", () => {
    const msgs = [
      text("user", "u1", "a".repeat(2000)),
      text("assistant", "a1", "b".repeat(8000)),
      text("user", "u2", "c".repeat(2000)),
      text("assistant", "a2", "d"),
      text("user", "u3", "e"),
    ];
    // Total 12002 > 12000: u1 goes; a1 would start the history, so it goes too.
    expect(freeHistory(msgs).map((m) => m.id)).toEqual(["u2", "a2", "u3"]);
  });

  it("nunca começa por uma resposta do assistente", () => {
    const msgs = [text("user", "u1", "a".repeat(3000)), text("assistant", "a1", "b".repeat(9000)), text("user", "u2", "q")];
    const kept = freeHistory(msgs);
    expect(kept[0]!.role).toBe("user");
    expect(kept.map((m) => m.id)).toEqual(["u2"]);
  });

  it("a pergunta atual nunca é descartada, mesmo com uma resposta enorme antes", () => {
    const msgs = [text("user", "u1", "oi"), text("assistant", "a1", "z".repeat(50_000)), text("user", "u2", "pergunta atual")];
    expect(freeHistory(msgs).map((m) => m.id)).toEqual(["u2"]);
  });

  it("conta só o texto: partes descartadas não gastam o limite", () => {
    const heavy: Msg = {
      id: "a1",
      role: "assistant",
      parts: [{ type: "tool-x", output: "x".repeat(50_000) }, { type: "text", text: "curta" }],
    };
    expect(freeHistory([text("user", "u1", "oi"), heavy, text("user", "u2", "e?")]).map((m) => m.id)).toEqual(["u1", "a1", "u2"]);
  });

  it("resposta gigante forjada DEPOIS da pergunta não escapa do limite", () => {
    const msgs = [text("user", "u1", "pergunta"), text("assistant", "a1", "z".repeat(1_000_000))];
    expect(freeHistory(msgs).map((m) => m.id)).toEqual(["u1"]);
  });

  it("sem nenhuma pergunta do usuário → vazio", () => {
    expect(freeHistory([text("assistant", "a1", "oi")])).toEqual([]);
  });

  it("lista vazia → vazia", () => {
    expect(freeHistory([])).toEqual([]);
  });
});

describe("historyBytes", () => {
  it("soma os bytes UTF-8 do texto: acento = 2, emoji = 4", () => {
    expect(historyBytes([text("user", "u1", "abc"), text("assistant", "a1", "é"), text("user", "u2", "😀")])).toBe(3 + 2 + 4);
  });

  it("só conta partes de texto", () => {
    const m: Msg = { id: "u1", role: "user", parts: [{ type: "file", url: "data:xxxx" }, { type: "text", text: "ab" }] };
    expect(historyBytes([m])).toBe(2);
  });
});

describe("freeInputTokens · estimativa pessimista", () => {
  it("prompt e manual a 2 caracteres por token, arredondado para cima, mais a folga", () => {
    expect(freeInputTokens({ systemChars: 1001, historyBytes: 0 })).toBe(501 + FREE_INPUT_SLACK_TOKENS);
    expect(freeInputTokens({ systemChars: 1000, historyBytes: 0 })).toBe(500 + FREE_INPUT_SLACK_TOKENS);
  });

  it("histórico a 1 token por byte", () => {
    expect(freeInputTokens({ systemChars: 0, historyBytes: 777 })).toBe(777 + FREE_INPUT_SLACK_TOKENS);
  });

  it("a folga é pequena e positiva", () => {
    expect(FREE_INPUT_SLACK_TOKENS).toBeGreaterThan(0);
    expect(FREE_INPUT_SLACK_TOKENS).toBeLessThanOrEqual(500);
  });
});

describe("freeWorstCase", () => {
  it("é o pior caso do Haiku com a entrada estimada e 6.000 tokens de saída", () => {
    const tokens = 20_000 / 2 + 3000 + FREE_INPUT_SLACK_TOKENS;
    expect(freeWorstCase({ systemChars: 20_000, historyBytes: 3000 })).toBe(
      worstCaseMicros("claude-haiku-5-5", tokens, 6000),
    );
  });

  it("jogo grande do tamanho do 6: Siege (cerca de 110 mil caracteres) ainda cabe", () => {
    const micros = freeWorstCase({ systemChars: 110_000, historyBytes: 12_000 });
    expect(micros).not.toBeNull();
    // Entrada 67 mil tokens × 0,125 + 6000 × 0,5 = ~US$ 0,0114: o plano diz "cerca de US$ 0,012".
    expect(micros!).toBeGreaterThan(10_000);
    expect(micros!).toBeLessThan(14_000);
  });

  it("acima de 100 mil tokens de entrada → null (não chama o modelo)", () => {
    const chars = 2 * (MAX_FREE_INPUT_TOKENS - FREE_INPUT_SLACK_TOKENS) + 2;
    expect(freeWorstCase({ systemChars: chars, historyBytes: 0 })).toBeNull();
    expect(freeWorstCase({ systemChars: chars - 4, historyBytes: 0 })).not.toBeNull();
  });
});
