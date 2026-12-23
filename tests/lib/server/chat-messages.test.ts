import { describe, expect, it } from "vitest";
import type { UIMessage } from "ai";
import { buildModelMessages } from "@/lib/server/chat-messages";
import { PARTIAL_MANUAL_NOTE, formatManualBlock } from "@/lib/core/context";
import { SYSTEM_PROMPT, buildSystemPrompt } from "@/lib/core/prompt";
import type { ContextChunk } from "@/lib/core/types";
import { AZUL, AZUL_MANUAL } from "../../helpers/chat";

// Pure assembly of what goes to the model, without a stream. The end-to-end version of these
// rules (and the byte-for-byte golden) lives in chat-handler*.test.ts.

const CHUNK: ContextChunk = { id: "azul#full", gameId: "azul", text: AZUL_MANUAL, source: "Manual completo" };
const CACHE = { anthropic: { cacheControl: { type: "ephemeral" } } };
const MANUAL_BLOCK = formatManualBlock(AZUL, [CHUNK]);
const PARTIAL_BLOCK = formatManualBlock(AZUL, [CHUNK], undefined, true);

const history: UIMessage[] = [
  { id: "u1", role: "user", parts: [{ type: "text", text: "Primeira?" }] },
  { id: "a1", role: "assistant", parts: [{ type: "text", text: "Resposta 1" }] },
  { id: "u2", role: "user", parts: [{ type: "text", text: "Segunda?" }] },
];

const HISTORY_AS_MODEL = [
  { role: "user", content: [{ type: "text", text: "Primeira?" }] },
  { role: "assistant", content: [{ type: "text", text: "Resposta 1" }] },
  { role: "user", content: [{ type: "text", text: "Segunda?" }] },
];

describe("buildModelMessages", () => {
  it("manual inteiro (anthropic): system → manual com breakpoint → histórico", () => {
    const messages = buildModelMessages({ game: AZUL, chunks: [CHUNK], provider: "anthropic", stableManual: true, history });
    expect(messages).toEqual([
      { role: "system", content: SYSTEM_PROMPT },
      { role: "system", content: MANUAL_BLOCK, providerOptions: CACHE },
      ...HISTORY_AS_MODEL,
    ]);
  });

  it("RAG (anthropic): breakpoint no system prompt, manual sem cache, nota fixa antes do histórico", () => {
    const messages = buildModelMessages({ game: AZUL, chunks: [CHUNK], provider: "anthropic", stableManual: false, history });
    expect(messages).toEqual([
      { role: "system", content: SYSTEM_PROMPT, providerOptions: CACHE },
      { role: "system", content: PARTIAL_BLOCK },
      { role: "system", content: PARTIAL_MANUAL_NOTE },
      ...HISTORY_AS_MODEL,
    ]);
  });

  it.each(["google", "openai"] as const)("%s: as mesmas mensagens, sem marcação de cache", (provider) => {
    for (const stableManual of [true, false]) {
      const messages = buildModelMessages({ game: AZUL, chunks: [CHUNK], provider, stableManual, history });
      expect(messages.slice(0, 2)).toEqual([
        { role: "system", content: SYSTEM_PROMPT },
        { role: "system", content: stableManual ? MANUAL_BLOCK : PARTIAL_BLOCK },
      ]);
      expect(messages.every((m) => m.providerOptions === undefined)).toBe(true);
    }
  });

  it("o estilo de resposta escolhe o system prompt", () => {
    const messages = buildModelMessages({
      game: AZUL,
      chunks: [CHUNK],
      answerStyle: "short_first",
      provider: "anthropic",
      stableManual: true,
      history,
    });
    expect(messages[0]).toEqual({ role: "system", content: buildSystemPrompt("short_first") });
    expect(buildSystemPrompt("short_first")).not.toBe(SYSTEM_PROMPT);
  });

  it("o prefixo não depende do histórico (cache)", () => {
    const a = buildModelMessages({ game: AZUL, chunks: [CHUNK], provider: "anthropic", stableManual: true, history: history.slice(0, 1) });
    const b = buildModelMessages({ game: AZUL, chunks: [CHUNK], provider: "anthropic", stableManual: true, history });
    expect(b.slice(0, 2)).toEqual(a.slice(0, 2));
    expect(a).toHaveLength(3);
    expect(b).toHaveLength(5);
  });
});
