import { describe, expect, it } from "vitest";
import { NOT_FOUND_ANSWERS, notFoundLanguage } from "@/lib/core/prompt";

// Phase M: the screen counts "not found" answers (answer_not_found_shown). Same rule as the evals:
// the exact phrase at the START of the answer, ignoring spaces and bold/italic.
describe("notFoundLanguage", () => {
  it("frase em português no início → pt-BR", () => {
    expect(notFoundLanguage(`${NOT_FOUND_ANSWERS["pt-BR"]}. Talvez a seção 4 ajude.`)).toBe("pt-BR");
  });

  it("frase em inglês no início → en", () => {
    expect(notFoundLanguage(`${NOT_FOUND_ANSWERS.en}.`)).toBe("en");
  });

  it("ignora espaços e negrito/itálico antes da frase", () => {
    expect(notFoundLanguage(`\n  **${NOT_FOUND_ANSWERS["pt-BR"]}.**`)).toBe("pt-BR");
    expect(notFoundLanguage(`_${NOT_FOUND_ANSWERS.en}_`)).toBe("en");
  });

  it("frase no meio da resposta não conta (é um aviso de lacuna, não uma recusa)", () => {
    expect(notFoundLanguage(`Cada jogador compra 2 cartas. ${NOT_FOUND_ANSWERS["pt-BR"]} sobre empates.`)).toBeNull();
  });

  it("resposta comum ou vazia → null", () => {
    expect(notFoundLanguage("Cada jogador compra 2 cartas (Fonte: 3. Turno, p. 5).")).toBeNull();
    expect(notFoundLanguage("")).toBeNull();
  });

  it("diferença de maiúsculas no início ainda conta", () => {
    expect(notFoundLanguage(NOT_FOUND_ANSWERS["pt-BR"].toUpperCase())).toBe("pt-BR");
  });
});
