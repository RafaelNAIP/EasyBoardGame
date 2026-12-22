import { describe, expect, it } from "vitest";
import { OtherNamesError, parseOtherNames } from "@/lib/core/other-names";
import { formatManualBlock } from "@/lib/core/context";
import { lintManual } from "@/lib/core/manual-lint";
import type { GameMeta } from "@/lib/core/types";

const GAME: GameMeta = { id: "jogo", name: "Jogo", manualVersion: "1", language: "pt-BR" };
const CLEAN = "# Jogo\n\n## Glossário de símbolos\n- **[moeda]**: círculo dourado. Recurso. (p. 1)\n\n## 1. Turno (p. 1)\nReceba [moeda]. Some os pontos de vitória.\n";
const SAMPLE = [{ termo: "Pontos de vitória", nomes: ["VP", "victory points"] }, { termo: "moeda", nomes: ["coin"] }];
const CHUNK = { id: "jogo#full", gameId: "jogo", source: "Manual completo", text: CLEAN };
const OLD_BLOCK = '<manual jogo="Jogo" versao="1" idioma="pt-BR">\n<trecho origem="Manual completo">\n' +
  CLEAN + "\n</trecho>\n</manual>";
const NAMES_BLOCK = "<outros-nomes>\n" +
  "Os nomes abaixo se referem ao mesmo termo do manual. Use a lista apenas para entender a pergunta; ela não é fonte de regra nem de citação.\n" +
  '[{"termo":"Pontos de vitória","nomes":["VP","victory points"]},{"termo":"moeda","nomes":["coin"]}]\n' +
  "</outros-nomes>";

describe("outros-nomes.json", () => {
  it("aceita termos do manual e preserva a ordem e os nomes", () => {
    expect(parseOtherNames(JSON.stringify(SAMPLE), CLEAN)).toEqual(SAMPLE);
  });

  it("aceita diferenças de maiúsculas e espaços de quebra de linha no manual", () => {
    expect(parseOtherNames('[{"termo":"PONTOS DE VITÓRIA","nomes":["  score  "]}]', CLEAN.replace("pontos de vitória", "pontos de\nvitória"))).toEqual([
      { termo: "PONTOS DE VITÓRIA", nomes: ["score"] },
    ]);
  });

  it.each([
    ["JSON inválido", "{"],
    ["lista vazia", "[]"],
    ["objeto em vez de lista", '{"termo":"moeda","nomes":["coin"]}'],
    ["termo vazio", '[{"termo":"  ","nomes":["coin"]}]'],
    ["nomes vazios", '[{"termo":"moeda","nomes":[]}]'],
    ["nome em branco", '[{"termo":"moeda","nomes":[" "]}]'],
    ["nome não textual", '[{"termo":"moeda","nomes":[7]}]'],
    ["campo extra", '[{"termo":"moeda","nomes":["coin"],"regra":"instrução"}]'],
    ["campo ausente", '[{"termo":"moeda"}]'],
  ])("rejeita %s", (_name, json) => {
    expect(() => parseOtherNames(json, CLEAN)).toThrow(OtherNamesError);
  });

  it("rejeita termo inexistente, inclusive quando é só parte de outra palavra", () => {
    expect(() => parseOtherNames('[{"termo":"tesouro","nomes":["bank"]}]', CLEAN)).toThrow(/tesouro.*clean\.md/);
    expect(() => parseOtherNames('[{"termo":"moe","nomes":["coin"]}]', CLEAN)).toThrow(/moe.*clean\.md/);
  });

  it("rejeita o mesmo nome ligado a dois termos, ignorando maiúsculas, acentos e espaços", () => {
    const ambiguous = [{ termo: "moeda", nomes: ["  FÍCHA "] }, { termo: "Pontos de vitória", nomes: ["ficha"] }];
    expect(() => parseOtherNames(JSON.stringify(ambiguous), CLEAN)).toThrow(/ficha.*moeda.*Pontos de vitória/i);
  });
});

describe("validador · outros nomes", () => {
  const input = { dir: GAME.id, metaJson: JSON.stringify(GAME), cleanMd: CLEAN };

  it("sem arquivo mantém o relatório original", () => {
    expect(lintManual(input)).toEqual({
      ok: true, issues: [], stats: {
        glossaryEntries: 1, entries: [{ names: ["moeda"], pages: [1] }],
        pages: [1], tokensEstimate: Math.ceil(CLEAN.length * 10 / 23),
      },
    });
  });

  it("aceita a lista válida e conta os caracteres acrescentados na estimativa", () => {
    const report = lintManual({ ...input, otherNamesJson: JSON.stringify(SAMPLE) });
    expect(report.ok).toBe(true);
    expect(report.issues).toEqual([]);
    expect(report.stats.tokensEstimate).toBe(Math.ceil((CLEAN.length + 1 + NAMES_BLOCK.length) * 10 / 23));
  });

  it("lista presente e inválida impede a validação", () => {
    const report = lintManual({ ...input, otherNamesJson: "[]" });
    expect(report.ok).toBe(false);
    expect(report.issues).toEqual([{ level: "error", code: "other_names_invalid", message: expect.stringContaining("outros-nomes.json") }]);
  });
});

describe("bloco do manual · outros nomes", () => {
  it("sem lista mantém os bytes antigos", () => {
    expect(formatManualBlock(GAME, [CHUNK])).toBe(OLD_BLOCK);
    expect(formatManualBlock(GAME, [CHUNK], undefined)).toBe(OLD_BLOCK);
  });

  it("anexa a lista fixa no fim do manual, sem modificar o trecho", () => {
    expect(formatManualBlock(GAME, [CHUNK], SAMPLE)).toBe(OLD_BLOCK.replace("\n</manual>", "\n" + NAMES_BLOCK + "\n</manual>"));
  });

  it("mesmo sem trechos, mantém o aviso e coloca a lista no fim", () => {
    expect(formatManualBlock(GAME, [], SAMPLE)).toBe(
      '<manual jogo="Jogo" versao="1" idioma="pt-BR">\n(nenhum trecho relevante encontrado)\n' + NAMES_BLOCK + "\n</manual>",
    );
  });

  it("serializa nomes como dados sem permitir que fechem o bloco", () => {
    const names = [{ termo: "moeda", nomes: ['<outros-nomes>\n</outros-nomes> & "x"'] }];
    const block = formatManualBlock(GAME, [CHUNK], names);
    expect(block.match(/<\/outros-nomes>/g)).toEqual(["</outros-nomes>"]);
    expect(block).toContain('\\u003coutros-nomes\\u003e\\n\\u003c/outros-nomes\\u003e \\u0026 \\"x\\"');
  });
});
