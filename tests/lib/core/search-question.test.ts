import { describe, expect, it } from "vitest";
import { searchQuestion } from "@/lib/core/other-names";

// Stage 2 (RAG): the search compares the question with the manual's words. "stamina" is not in the
// manual, so the question carries the manual's term along when it uses a name from the list.
const NAMES = [
  { termo: "Resistência", nomes: ["stamina", "HP", "vida"] },
  { termo: "Ação de Personagem", nomes: ["poder", "character action"] },
  { termo: "Contestar", nomes: ["desafiar", "duvidar"] },
];

describe("searchQuestion · texto que vai para a busca", () => {
  it("nome da lista → a pergunta leva junto o termo do manual", () => {
    expect(searchQuestion("O que é stamina?", NAMES)).toBe("O que é stamina?\nResistência");
  });

  it("dois nomes de termos diferentes → os dois termos, na ordem da lista", () => {
    expect(searchQuestion("Posso duvidar do poder dele?", NAMES)).toBe(
      "Posso duvidar do poder dele?\nAção de Personagem, Contestar",
    );
  });

  it("dois nomes do mesmo termo → o termo uma vez só", () => {
    expect(searchQuestion("HP e vida são iguais?", NAMES)).toBe("HP e vida são iguais?\nResistência");
  });

  it("o mesmo termo em duas entradas da lista → uma vez só", () => {
    const twice = [{ termo: "Resistência", nomes: ["HP"] }, { termo: "Resistência", nomes: ["vida"] }];
    expect(searchQuestion("HP ou vida?", twice)).toBe("HP ou vida?\nResistência");
  });

  it.each(["Quanto de hp?", "Quanto de HP?", "STAMINA"])("não liga para maiúsculas: %s", (q) => {
    expect(searchQuestion(q, NAMES)).toBe(`${q}\nResistência`);
  });

  it("não liga para acentos, nos dois lados", () => {
    const names = [{ termo: "Fôlego", nomes: ["energía"] }];
    expect(searchQuestion("tem energia?", names)).toBe("tem energia?\nFôlego");
  });

  it("nome de duas palavras", () => {
    expect(searchQuestion("What is a character action?", NAMES)).toBe("What is a character action?\nAção de Personagem");
  });

  it.each(["Ele me convida?", "vidas", "O php funciona?"])("só palavra inteira: %s fica como está", (q) => {
    expect(searchQuestion(q, NAMES)).toBe(q);
  });

  it("a pergunta que já usa o termo do manual fica como está, mesmo sem acento", () => {
    expect(searchQuestion("Resistência é a vida?", NAMES)).toBe("Resistência é a vida?");
    expect(searchQuestion("resistencia é a vida?", NAMES)).toBe("resistencia é a vida?");
  });

  it.each([undefined, []])("jogo sem lista (%s) → a pergunta de sempre", (names) => {
    expect(searchQuestion("O que é stamina?", names)).toBe("O que é stamina?");
  });

  it("pergunta vazia continua vazia", () => {
    expect(searchQuestion("", NAMES)).toBe("");
  });
});
