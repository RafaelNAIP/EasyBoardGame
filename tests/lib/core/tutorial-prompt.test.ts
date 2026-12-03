import { describe, expect, it } from "vitest";
import { extractPrompt, PromptNotFoundError } from "@/lib/core/tutorial-prompt";

// O prompt do tutorial vem de docs/PROMPT-CLEAN-MD.md (um lugar só). Ele fica entre uma linha
// "````text" e a próxima linha "````". Quatro crases porque o prompt tem blocos de ``` dentro.

const DOC = [
  "# Título",
  "Texto de antes.",
  "",
  "````text",
  "Linha 1 do prompt.",
  "",
  "```json",
  '{ "id": "x" }',
  "```",
  "Última linha.",
  "````",
  "",
  "Texto de depois.",
].join("\n");

describe("extractPrompt", () => {
  it("devolve só o que está entre as cercas, com os blocos ``` de dentro intactos", () => {
    expect(extractPrompt(DOC)).toBe(
      ["Linha 1 do prompt.", "", "```json", '{ "id": "x" }', "```", "Última linha."].join("\n"),
    );
  });

  it("aceita fim de linha do Windows (\\r\\n) e devolve com \\n", () => {
    expect(extractPrompt(DOC.replace(/\n/g, "\r\n"))).toBe(
      ["Linha 1 do prompt.", "", "```json", '{ "id": "x" }', "```", "Última linha."].join("\n"),
    );
  });

  it("pega o primeiro bloco quando há mais de um", () => {
    const two = `${DOC}\n\n\`\`\`\`text\nOutro prompt\n\`\`\`\`\n`;
    expect(extractPrompt(two)).toContain("Linha 1 do prompt.");
    expect(extractPrompt(two)).not.toContain("Outro prompt");
  });

  it("a cerca precisa estar sozinha na linha ('````text' no meio de uma frase não conta)", () => {
    const inline = "Use um bloco ````text assim.\n````text\nCerto.\n````";
    expect(extractPrompt(inline)).toBe("Certo.");
  });

  it.each([
    ["sem bloco", "# Só texto\n\nNada aqui."],
    ["bloco sem fechar", "````text\nComeça e não termina.\n"],
    ["bloco vazio", "````text\n\n   \n````"],
    ["cerca de três crases não conta", "```text\nTrês crases.\n```"],
  ])("%s → PromptNotFoundError", (_n, doc) => {
    expect(() => extractPrompt(doc)).toThrow(PromptNotFoundError);
  });
});
