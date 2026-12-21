import { describe, expect, it } from "vitest";
import { ANSWER_STYLES, NOT_FOUND_ANSWERS, buildSystemPrompt, promptVersion } from "@/lib/core/prompt";

describe.each(ANSWER_STYLES)("prompt E2 · %s", (style) => {
  const prompt = buildSystemPrompt(style);

  it("reconhece equivalentes claros e responde com nome do manual e fonte", () => {
    expect(prompt).toMatch(/Use o conhecimento de idiomas e vocabulário de jogos para entender a pergunta/);
    expect(prompt).toMatch(/Quando uma palavra ou expressão for um equivalente claro de um termo do manual, responda diretamente, diga o nome como está no manual e cite a fonte, mesmo que a palavra da pergunta não apareça nele/);
  });

  it("recusa equivalências incertas, assuntos próximos e informações ausentes", () => {
    expect(prompt).toMatch(/Não use conhecimento prévio sobre as regras do jogo/);
    expect(prompt).toMatch(/Se a equivalência for incerta, houver apenas um assunto parecido ou faltar a informação pedida no manual, siga a regra de "Quando não estiver no manual"/);
  });

  it("escolhe a frase exata de recusa pelo idioma da pergunta completa", () => {
    expect(prompt).toMatch(/Escolha a frase pelo idioma da última pergunta como um todo, independentemente do idioma do manual, do site ou de palavras isoladas em outro idioma/);
    expect(prompt).toContain(NOT_FOUND_ANSWERS["pt-BR"]);
    expect(prompt).toContain(NOT_FOUND_ANSWERS.en);
  });

  it("identifica o prompt novo nos resultados da comparação com o E1", () => {
    expect(promptVersion(style)).not.toMatch(/^2026-12-08\.1(?:\+|$)/);
  });
});
