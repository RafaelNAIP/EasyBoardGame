import { describe, expect, it } from "vitest";
import { isTeachingRequest } from "@/lib/core/answer-mode";

// Phase R: "teach me from scratch" needs almost the whole manual. In RAG mode only 4 excerpts
// arrive and the lesson comes out incomplete (eval 2026-12-08: the scoring was missing), so these
// requests go to the whole manual. Cheap word check, no model call.
describe("isTeachingRequest", () => {
  it.each([
    "Me ensina a jogar do zero, passo a passo.",
    "me ensine a jogar",
    "Como se joga?",
    "como jogar esse jogo",
    "Explica do começo, por favor",
    "explique do zero",
    "Teach me to play",
    "teach me how to play this game",
    "How do you play?",
    "Explain from the start",
    "explain it from scratch, step by step",
  ])("pedido de aula → true: %s", (q) => {
    expect(isTeachingRequest(q)).toBe(true);
  });

  it.each([
    "Posso atirar duas vezes na mesma ativação?",
    "O que o ícone de olho significa?",
    "Quantos cubos de carga o Atacante recebe?",
    "Can I shoot twice?",
    "Como funciona o arame farpado?",
    "What happens when an operator is stunned?",
    "Quem joga primeiro?",
    "",
  ])("pergunta pontual → false: %s", (q) => {
    expect(isTeachingRequest(q)).toBe(false);
  });
});
