import { describe, expect, it } from "vitest";
import { formatManualBlock, lastUserQuestion } from "@/lib/core/context";
import type { ContextChunk, GameMeta } from "@/lib/core/types";

const GAME: GameMeta = {
  id: "azul",
  name: "Azul",
  manualVersion: "2ª ed.",
  language: "pt-BR",
};

function chunk(over: Partial<ContextChunk> = {}): ContextChunk {
  return { id: "azul#full", gameId: "azul", text: "# Azul\nRegras.", source: "Manual completo", ...over };
}

describe("formatManualBlock", () => {
  it("envolve o chunk em <manual> com nome, versão e idioma do jogo (formato exato)", () => {
    expect(formatManualBlock(GAME, [chunk()])).toBe(
      '<manual jogo="Azul" versao="2ª ed." idioma="pt-BR">\n' +
        '<trecho origem="Manual completo">\n' +
        "# Azul\nRegras.\n" +
        "</trecho>\n" +
        "</manual>",
    );
  });

  it("um <trecho origem=...> por chunk, na ordem recebida", () => {
    const block = formatManualBlock(GAME, [
      chunk({ id: "a", source: "3. Turno (p. 3)", text: "Turno." }),
      chunk({ id: "b", source: "1. Objetivo (p. 2)", text: "Objetivo." }),
    ]);
    expect(block).toBe(
      '<manual jogo="Azul" versao="2ª ed." idioma="pt-BR">\n' +
        '<trecho origem="3. Turno (p. 3)">\nTurno.\n</trecho>\n' +
        '<trecho origem="1. Objetivo (p. 2)">\nObjetivo.\n</trecho>\n' +
        "</manual>",
    );
  });

  it("preserva o texto do chunk sem alterar bytes (CRLF, espaços, BOM)", () => {
    const text = "﻿  linha 1\r\nlinha 2  \n\n";
    const block = formatManualBlock(GAME, [chunk({ text })]);
    expect(block).toBe(
      '<manual jogo="Azul" versao="2ª ed." idioma="pt-BR">\n' +
        '<trecho origem="Manual completo">\n' +
        text +
        "\n</trecho>\n" +
        "</manual>",
    );
  });

  it("é byte a byte estável para a mesma entrada (cache)", () => {
    const a = formatManualBlock(GAME, [chunk(), chunk({ id: "x", source: "S" })]);
    const b = formatManualBlock({ ...GAME }, [chunk(), chunk({ id: "x", source: "S" })]);
    expect(b).toBe(a);
  });

  it("não inclui score, id do chunk nem campos opcionais do jogo", () => {
    const block = formatManualBlock(
      { ...GAME, description: "DESCRICAO-VOLATIL", minPlayers: 2, coverImage: "/capa.png" },
      [chunk({ id: "ID-DO-CHUNK-123", score: 0.987654 })],
    );
    expect(block).toBe(formatManualBlock(GAME, [chunk()]));
    expect(block).not.toContain("0.987654");
    expect(block).not.toContain("ID-DO-CHUNK-123");
    expect(block).not.toContain("DESCRICAO-VOLATIL");
  });

  it("escapa aspas e caracteres especiais em atributos", () => {
    const block = formatManualBlock(
      { ...GAME, name: 'Jogo "Bom" & <Mau>', manualVersion: 'v"2"' },
      [chunk({ source: 'Seção "3" <a> & b' })],
    );
    expect(block).toBe(
      '<manual jogo="Jogo &quot;Bom&quot; &amp; &lt;Mau&gt;" versao="v&quot;2&quot;" idioma="pt-BR">\n' +
        '<trecho origem="Seção &quot;3&quot; &lt;a&gt; &amp; b">\n' +
        "# Azul\nRegras.\n" +
        "</trecho>\n" +
        "</manual>",
    );
  });

  it("não escapa o texto do manual (só atributos)", () => {
    const text = 'Pague 2 [moeda] & diga "uno" <se puder>';
    expect(formatManualBlock(GAME, [chunk({ text })])).toContain(`\n${text}\n</trecho>`);
  });

  it("partes do manual (RAG): a etiqueta é <secao>, com os mesmos escapes; o manual inteiro segue com <trecho>", () => {
    const chunks = [chunk({ source: 'Seção "3"', text: "Turno." }), chunk({ source: "1. Objetivo", text: "Vence." })];
    expect(formatManualBlock(GAME, chunks, undefined, true)).toBe(
      formatManualBlock(GAME, []).replace(
        "(nenhum trecho relevante encontrado)",
        '<secao origem="Seção &quot;3&quot;">\nTurno.\n</secao>\n<secao origem="1. Objetivo">\nVence.\n</secao>',
      ),
    );
    expect(formatManualBlock(GAME, chunks, undefined, false)).toBe(formatManualBlock(GAME, chunks));
  });

  it("chunks vazios → bloco com aviso de nenhum trecho", () => {
    expect(formatManualBlock(GAME, [])).toBe(
      '<manual jogo="Azul" versao="2ª ed." idioma="pt-BR">\n' +
        "(nenhum trecho relevante encontrado)\n" +
        "</manual>",
    );
  });
});

describe("lastUserQuestion", () => {
  it("devolve o conteúdo da última mensagem do usuário", () => {
    expect(
      lastUserQuestion([
        { role: "user", content: "primeira" },
        { role: "assistant", content: "resposta" },
        { role: "user", content: "segunda" },
      ]),
    ).toBe("segunda");
  });

  it("ignora mensagens do assistente no fim", () => {
    expect(
      lastUserQuestion([
        { role: "user", content: "pergunta" },
        { role: "assistant", content: "resposta 1" },
        { role: "assistant", content: "resposta 2" },
      ]),
    ).toBe("pergunta");
  });

  it("devolve o conteúdo sem alterar (sem trim)", () => {
    expect(lastUserQuestion([{ role: "user", content: "  oi?\n" }])).toBe("  oi?\n");
  });

  it("devolve '' quando não há mensagens do usuário", () => {
    expect(lastUserQuestion([{ role: "assistant", content: "olá" }])).toBe("");
  });

  it("devolve '' para lista vazia", () => {
    expect(lastUserQuestion([])).toBe("");
  });
});
