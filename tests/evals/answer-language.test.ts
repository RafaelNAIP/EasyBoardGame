import { describe, expect, it } from "vitest";
import { answerLanguage } from "../../evals/answer-language";

// Phase L: the bot answers in the question's language. grade() needs to know which language an
// answer is in, without an LLM: counts common words of each language, ignoring what legitimately
// stays in the manual's language (citations, glossary markers, code).

describe("answerLanguage", () => {
  it("resposta em português", () => {
    expect(
      answerLanguage("**Sim.** Você pode comprar 2 cartas, mas não pode jogar uma carta no mesmo turno (Fonte: 3. Turno, p. 3)."),
    ).toBe("pt-BR");
  });

  it("resposta em inglês", () => {
    expect(
      answerLanguage("**Yes.** You can draw 2 cards, but you cannot play a card on the same turn (Source: 3. Turn, p. 3)."),
    ).toBe("en");
  });

  it("inglês citando títulos e ícones em português continua inglês", () => {
    const answer =
      "Each attacker must spend 1 action to breach the wall with the [destruição amarela] icon. " +
      "(Source: 4. Ações dos agentes, 4.2 Destruição de paredes e de piso, p. 12)";
    expect(answerLanguage(answer)).toBe("en");
  });

  it("português citando um título em inglês continua português", () => {
    expect(
      answerLanguage("O jogador que tiver mais pontos vence a partida. (Fonte: 9. End of the Game and Scoring, p. 20)"),
    ).toBe("pt-BR");
  });

  it("código e marcadores não contam", () => {
    expect(answerLanguage("Use `the and of to with` [the and of] (Fonte: the and of)")).toBeUndefined();
  });

  it.each(["Sim.", "Yes.", "3", "", "**2–4**", "Yes, you can.", "Sim, com 2."])("pouco texto (%j) → sem veredito", (text) => {
    expect(answerLanguage(text)).toBeUndefined();
  });

  it("maiúsculas e pontuação não atrapalham", () => {
    expect(answerLanguage("THE PLAYER WITH THE MOST POINTS WINS, AND THE GAME ENDS.")).toBe("en");
    expect(answerLanguage("O JOGADOR COM MAIS PONTOS VENCE, E A PARTIDA ACABA.")).toBe("pt-BR");
  });
});

describe("answerLanguage · empate", () => {
  it("metade de cada idioma → sem veredito (não chuta)", () => {
    expect(answerLanguage("the and não que")).toBeUndefined();
    expect(answerLanguage("you can com para each")).toBe("en");
  });
});
