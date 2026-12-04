import { describe, expect, it } from "vitest";
import { citationLabel, parseCitations } from "@/lib/ui/citations";

describe("citationLabel", () => {
  it.each([
    ["3. Turno, p. 3", "§3 · p. 3"],
    ["3. Turno, 3.1 Comprar, p. 3", "§3.1 · p. 3"], // uses the most specific section (the last one)
    ["4. Fim de jogo, p. 4", "§4 · p. 4"],
    ["2.1.3 Componentes, p. 12", "§2.1.3 · p. 12"],
    ["3. Turno", "§3"], // no page
    ["p. 7", "p. 7"], // page only
    ["Turno, p. 3", "p. 3"],
    ["5. Combate, pp. 8-9", "§5 · p. 8-9"], // page range
    ["5. Combate, p. 8–9", "§5 · p. 8–9"],
    ["Glossário de símbolos", "Glossário de símbolos"], // nothing numbered → the text itself
    ["  3. Turno ,  p.3 ", "§3 · p. 3"], // irregular spacing
  ])("%s → %s", (source, label) => {
    expect(citationLabel(source)).toBe(label);
  });

  it("número dentro do texto da seção não vira seção", () => {
    expect(citationLabel("3. Compre 2 cartas, p. 3")).toBe("§3 · p. 3");
  });
});

describe("parseCitations", () => {
  it("texto sem citação → um único trecho de texto", () => {
    expect(parseCitations("Sim, pode.")).toEqual([{ type: "text", text: "Sim, pode." }]);
  });

  it("texto vazio → nenhum trecho", () => {
    expect(parseCitations("")).toEqual([]);
  });

  it("separa texto antes e depois da citação, preservando espaços e pontuação", () => {
    expect(parseCitations("Compre 2 cartas (Fonte: 3. Turno, 3.1 Comprar, p. 3). Depois passe.")).toEqual([
      { type: "text", text: "Compre 2 cartas " },
      { type: "citation", source: "3. Turno, 3.1 Comprar, p. 3", label: "§3.1 · p. 3" },
      { type: "text", text: ". Depois passe." },
    ]);
  });

  it("várias citações no mesmo texto, na ordem", () => {
    const segs = parseCitations("A (Fonte: 1. Objetivo, p. 2) e B (Fonte: 4. Fim, p. 4)");
    expect(segs).toEqual([
      { type: "text", text: "A " },
      { type: "citation", source: "1. Objetivo, p. 2", label: "§1 · p. 2" },
      { type: "text", text: " e B " },
      { type: "citation", source: "4. Fim, p. 4", label: "§4 · p. 4" },
    ]);
  });

  it("citação no início e no fim não gera trecho de texto vazio", () => {
    expect(parseCitations("(Fonte: 3. Turno, p. 3)")).toEqual([
      { type: "citation", source: "3. Turno, p. 3", label: "§3 · p. 3" },
    ]);
  });

  it("aceita um nível de parênteses dentro da fonte (títulos copiados do manual)", () => {
    expect(parseCitations("Ok (Fonte: 3. Turno (p. 3)).")).toEqual([
      { type: "text", text: "Ok " },
      { type: "citation", source: "3. Turno (p. 3)", label: "§3 · p. 3" },
      { type: "text", text: "." },
    ]);
  });

  it("várias fontes separadas por ';' viram selos separados", () => {
    expect(parseCitations("X (Fonte: 3. Turno, p. 3; 4. Fim, p. 4)")).toEqual([
      { type: "text", text: "X " },
      { type: "citation", source: "3. Turno, p. 3", label: "§3 · p. 3" },
      { type: "citation", source: "4. Fim, p. 4", label: "§4 · p. 4" },
    ]);
  });

  it("aceita 'fonte' minúsculo e sem espaço após os dois-pontos", () => {
    expect(parseCitations("(fonte:3. Turno, p. 3)")).toEqual([
      { type: "citation", source: "3. Turno, p. 3", label: "§3 · p. 3" },
    ]);
  });

  it("parênteses comuns não são citação", () => {
    expect(parseCitations("Jogue 1 carta (pagando o custo).")).toEqual([
      { type: "text", text: "Jogue 1 carta (pagando o custo)." },
    ]);
  });

  it("'(Fonte:' sem fechar fica como texto", () => {
    expect(parseCitations("Veja (Fonte: 3. Turno")).toEqual([{ type: "text", text: "Veja (Fonte: 3. Turno" }]);
  });

  it("'(Fonte: )' vazio fica como texto", () => {
    expect(parseCitations("a (Fonte: ) b")).toEqual([{ type: "text", text: "a (Fonte: ) b" }]);
  });
});

// Phase L: answers in English cite with "(Source: …)"; the badge and the evals read both.
describe("parseCitations · em inglês", () => {
  it("'(Source: …)' vira citação, com o mesmo rótulo curto", () => {
    expect(parseCitations("Yes. (Source: 3. Turn, 3.1 Draw, p. 3)")).toEqual([
      { type: "text", text: "Yes. " },
      { type: "citation", source: "3. Turn, 3.1 Draw, p. 3", label: "§3.1 · p. 3" },
    ]);
  });

  it("minúsculo e várias fontes", () => {
    expect(parseCitations("(source: p. 2; 4. End, p. 7)").map((s) => s.type === "citation" && s.label)).toEqual([
      "p. 2",
      "§4 · p. 7",
    ]);
  });

  it("palavras parecidas não são citação", () => {
    for (const t of ["(Sources: p. 2)", "(Resource: p. 2)", "(Fontes: p. 2)"]) {
      expect(parseCitations(t)).toEqual([{ type: "text", text: t }]);
    }
  });
});
