import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "@/messages/en.json";
import pt from "@/messages/pt-BR.json";

/** The question on the share image is the first thing people see: it must match the example rulebook. */
const manual = readFileSync("manuais/exemplo/clean.md", "utf8");

describe("exemplo da imagem de compartilhamento", () => {
  it("pergunta sobre comprar e jogar no mesmo turno, que o manual de exemplo proíbe", () => {
    expect(manual).toContain("No seu turno, faça exatamente UMA ação:");
    expect(manual).toContain("Você não pode comprar cartas e jogar uma carta no mesmo turno.");
    expect([pt.og.question, pt.og.answer]).toEqual([
      "Posso comprar e jogar no mesmo turno?",
      "Não. Você faz exatamente uma ação por turno",
    ]);
    expect([en.og.question, en.og.answer]).toEqual([
      "Can I draw and play in the same turn?",
      "No. You take exactly one action per turn",
    ]);
  });

  it("cita a seção e a página em que a regra está", () => {
    expect(manual).toContain("## 3. Turno (p. 3)");
    expect(pt.og.source).toBe("3. Turno, p. 3");
    expect(en.og.source).toBe("3. Turn, p. 3");
  });
});
