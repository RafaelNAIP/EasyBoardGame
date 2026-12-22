import "server-only";
import { simulateReadableStream, type LanguageModel } from "ai";
import { MockLanguageModelV2 } from "ai/test";
import { NOT_FOUND_ANSWERS } from "../core/prompt";

/**
 * Canned answer of the fake model, split in the pieces it streams. It cites a page of the
 * versioned example manual (manuais/exemplo) in the same "(Fonte: …)" format the real model uses.
 */
const FAKE_ANSWER_PIECES = [
  "Cada jogador ",
  "recebe **5 cartas** ",
  "e **3 [moeda]** ",
  "na preparação. ",
  "O jogador mais novo começa. ",
  "(Fonte: 2. Preparação (p. 2))",
];

/**
 * Fake model for the Playwright E2E (Phase 7.5): no network, no tokens. Streams the canned answer
 * piece by piece with a pause between pieces, so the browser sees a real streaming answer.
 * Only lib/server/container.ts picks it, and only with E2E_FAKE_LLM=1 (never on a Vercel deploy).
 */
export function fakeLanguageModel(modelId: string, chunkDelayMs = 150): LanguageModel {
  return new MockLanguageModelV2({
    provider: "e2e-fake",
    modelId,
    doStream: async ({ prompt }) => {
      const last = prompt.at(-1);
      const question = last?.role === "user" ? last.content.find((part) => part.type === "text")?.text : undefined;
      let refusal: string | undefined;
      if (question === "Posso trocar pontos por cartas?") refusal = NOT_FOUND_ANSWERS["pt-BR"];
      if (question === "Can I trade points for cards?") refusal = NOT_FOUND_ANSWERS.en;
      const pieces = refusal ? [refusal, "."] : FAKE_ANSWER_PIECES;
      return {
        stream: simulateReadableStream({
          initialDelayInMs: chunkDelayMs,
          chunkDelayInMs: chunkDelayMs,
          chunks: [
            { type: "stream-start", warnings: [] },
            { type: "text-start", id: "fake" },
            ...pieces.map((delta) => ({ type: "text-delta" as const, id: "fake", delta })),
            { type: "text-end", id: "fake" },
            {
              type: "finish",
              finishReason: "stop",
              usage: { inputTokens: 100, outputTokens: pieces.length, totalTokens: 100 + pieces.length },
            },
          ],
        }),
      };
    },
  });
}
