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
    expect(prompt).toContain('Se a equivalência for incerta ou houver apenas um assunto parecido, siga a regra de "Quando não estiver no manual".');
    expect(prompt).toContain("Uma regra de outro assunto, modo ou variante não serve como resposta à pergunta.");
    expect(prompt).toContain("Se não for possível responder com as regras do manual, ou seja, se a informação necessária não estiver no bloco <manual>, mesmo que ele traga só trechos, comece a resposta exatamente com a frase do idioma da pergunta.");
  });

  it("aplica regra geral mesmo sem uma descrição literal do caso", () => {
    expect(prompt).toContain("aplicando uma regra geral a uma situação que ele não descreve literalmente");
  });

  it("corrige premissas e abre pela resposta com fonte quando o manual permite responder", () => {
    expect(prompt).toContain("corrigindo uma premissa incorreta sobre algo que o manual define, comece pela resposta direta e cite a fonte. Não use a frase de recusa nesse caso.");
  });

  it("recusa mecanismo inexistente mesmo quando pode dizer que não existe", () => {
    expect(prompt).toContain("Se a pergunta pressupõe uma regra, ação ou mecanismo que o manual não define, comece pela frase de recusa, mesmo que seja possível dizer que isso não existe.");
  });

  it("escolhe a frase exata de recusa pelo idioma da pergunta completa", () => {
    expect(prompt).toMatch(/Escolha a frase pelo idioma da última pergunta como um todo, independentemente do idioma do manual, do site ou de palavras isoladas em outro idioma/);
    expect(prompt).toContain(NOT_FOUND_ANSWERS["pt-BR"]);
    expect(prompt).toContain(NOT_FOUND_ANSWERS.en);
  });

  it("identifica o prompt novo nos resultados da comparação com o E1", () => {
    expect(promptVersion(style)).not.toMatch(/^2026-12-08\.1(?:\+|$)/);
    expect(promptVersion(style)).not.toMatch(/^2026-12-21\.1(?:\+|$)/);
    expect(promptVersion(style)).not.toMatch(/^2026-12-21\.2(?:\+|$)/);
  });
});
