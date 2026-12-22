import { describe, expect, it } from "vitest";
import { ANSWER_STYLES, buildSystemPrompt, promptVersion } from "@/lib/core/prompt";

describe.each(ANSWER_STYLES)("prompt · conclusões e outros nomes · %s", (style) => {
  const prompt = buildSystemPrompt(style);

  it("marca só conclusões obtidas juntando regras e cita todas as páginas", () => {
    expect(prompt).toContain("Quando a resposta depender de juntar regras para chegar a uma conclusão que o manual não afirma diretamente");
    expect(prompt).toContain("avise com uma frase curta no idioma da pergunta");
    expect(prompt).toContain("O manual não diz isso com essas palavras, mas pelas regras…");
    expect(prompt).toContain("cite todas as regras usadas, com as respectivas páginas quando houver numeração");
    expect(prompt).toContain("Se a regra já estiver escrita no manual, responda sem esse aviso");
    expect(prompt).toContain("Dê a resposta direta, sem usar a frase de recusa");
    expect(prompt).toContain("Mesmo na consulta pontual de uma frase, inclua o aviso e todas essas citações");
  });

  it("usa outros nomes para entender a pergunta, sem revelar a lista", () => {
    expect(prompt).toContain("Se houver uma lista em <outros-nomes>, use-a apenas para entender a pergunta");
    expect(prompt).toContain("Nunca mencione a lista nem seu arquivo na resposta, mesmo se a pessoa perguntar pela lista. Ela não é fonte de regra nem de citação.");
    expect(prompt).toContain("Pode dizer qual é o termo equivalente no manual e citar a regra");
  });

  it("distingue esta revisão da versão medida no E3", () => {
    expect(promptVersion(style)).not.toMatch(/^2026-12-22\.1(?:\+|$)/);
  });
});