import { describe, expect, it } from "vitest";
import { buildReport, formatTable, regradeResults, reportFileName, runCases, summarize } from "../../evals/report";
import type { EvalCase, EvalResult } from "../../evals/types";

function kase(id: string): EvalCase {
  return { id, gameId: "exemplo", question: `pergunta ${id}`, mode: "consulta", expect: "answer" };
}
const ok = (c: EvalCase, answer: string): EvalResult => ({ caseId: c.id, passed: true, answer, failures: [] });

const PASS: EvalResult = { caseId: "a", passed: true, answer: "x", failures: [] };
const FAIL: EvalResult = { caseId: "b", passed: false, answer: "y", failures: ['faltou: "3"', "sem citação"] };

describe("runCases", () => {
  it("pergunta cada caso uma vez e devolve os resultados na ordem do gabarito", async () => {
    const cases = ["c1", "c2", "c3", "c4"].map(kase);
    const asked: string[] = [];
    // respostas chegam fora de ordem (a primeira é a mais lenta)
    const ask = async (c: EvalCase) => {
      asked.push(c.id);
      await new Promise((r) => setTimeout(r, c.id === "c1" ? 30 : 1));
      return `resp ${c.id}`;
    };
    const results = await runCases(cases, ask, ok, { concurrency: 2 });
    expect(asked.sort()).toEqual(["c1", "c2", "c3", "c4"]);
    expect(results).toEqual(cases.map((c) => ok(c, `resp ${c.id}`)));
  });

  it("nunca passa do limite de concorrência e usa o limite todo", async () => {
    let running = 0;
    let peak = 0;
    const ask = async () => {
      running++;
      peak = Math.max(peak, running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
      return "x";
    };
    await runCases(["a", "b", "c", "d", "e", "f", "g"].map(kase), ask, ok, { concurrency: 3 });
    expect(peak).toBe(3);
  });

  it("erro num caso vira falha daquele caso, sem abortar os outros", async () => {
    const ask = async (c: EvalCase) => {
      if (c.id === "b") throw new Error("HTTP 529");
      return "ok";
    };
    const results = await runCases(["a", "b", "c"].map(kase), ask, ok, { concurrency: 1 });
    expect(results).toEqual([
      ok(kase("a"), "ok"),
      { caseId: "b", passed: false, answer: "", failures: ["erro: HTTP 529"] },
      ok(kase("c"), "ok"),
    ]);
  });

  it("erro que não é Error também vira falha", async () => {
    const ask = async () => {
      throw "boom";
    };
    const [r] = await runCases([kase("a")], ask, ok, { concurrency: 1 });
    expect(r!.failures).toEqual(["erro: boom"]);
  });

  it("sem casos → lista vazia", async () => {
    expect(await runCases([], async () => "x", ok, { concurrency: 4 })).toEqual([]);
  });
});

describe("summarize", () => {
  it("conta acertos, falhas e a taxa", () => {
    expect(summarize([PASS, FAIL, PASS, PASS])).toEqual({ total: 4, passed: 3, failed: 1, passRate: 0.75 });
  });

  it("sem resultados → taxa 0 (sem dividir por zero)", () => {
    expect(summarize([])).toEqual({ total: 0, passed: 0, failed: 0, passRate: 0 });
  });
});

describe("formatTable", () => {
  it("uma linha por caso (✓/✗ + falhas) e o total no fim", () => {
    expect(formatTable([PASS, FAIL])).toBe(
      ["✓ a", '✗ b — faltou: "3"; sem citação', "", "1/2 casos passaram (50%)"].join("\n"),
    );
  });

  it("arredonda a porcentagem", () => {
    const three = [PASS, FAIL, { ...FAIL, caseId: "c" }];
    expect(formatTable(three).split("\n").at(-1)).toBe("1/3 casos passaram (33%)");
  });
});

describe("buildReport", () => {
  it("guarda versão do prompt, modelo, URL, data ISO, resumo e resultados", () => {
    const startedAt = new Date("2026-11-18T14:05:09.123Z");
    expect(
      buildReport([PASS, FAIL], {
        promptVersion: "2026-11-09.1",
        model: "claude-opus-5-5",
        baseUrl: "http://localhost:3000",
        startedAt,
      }),
    ).toEqual({
      promptVersion: "2026-11-09.1",
      model: "claude-opus-5-5",
      baseUrl: "http://localhost:3000",
      startedAt: "2026-11-18T14:05:09.123Z",
      summary: { total: 2, passed: 1, failed: 1, passRate: 0.5 },
      results: [PASS, FAIL],
    });
  });
});

describe("regradeResults", () => {
  // grade falso: passa só se a resposta for "certa"
  const strict = (c: EvalCase, answer: string): EvalResult => ({
    caseId: c.id,
    passed: answer === "certa",
    answer,
    failures: answer === "certa" ? [] : ["errada"],
  });

  it("recorrige cada resposta salva com o grade atual (ignora o veredito antigo)", () => {
    const saved: EvalResult[] = [
      { caseId: "a", passed: false, answer: "certa", failures: ["regra antiga"] },
      { caseId: "b", passed: true, answer: "outra", failures: [] },
    ];
    expect(regradeResults(saved, [kase("a"), kase("b")], strict)).toEqual([
      { caseId: "a", passed: true, answer: "certa", failures: [] },
      { caseId: "b", passed: false, answer: "outra", failures: ["errada"] },
    ]);
  });

  it("usa o caso atual do gabarito pelo id, não pela posição", () => {
    const seen: string[] = [];
    const spy = (c: EvalCase, answer: string) => {
      seen.push(c.id);
      return strict(c, answer);
    };
    const saved: EvalResult[] = [
      { caseId: "b", passed: true, answer: "certa", failures: [] },
      { caseId: "a", passed: true, answer: "certa", failures: [] },
    ];
    regradeResults(saved, [kase("a"), kase("b")], spy);
    expect(seen).toEqual(["b", "a"]);
  });

  it("caso que saiu do gabarito vira falha, sem chamar o grade", () => {
    let calls = 0;
    const counting = (c: EvalCase, a: string) => {
      calls++;
      return strict(c, a);
    };
    const saved: EvalResult[] = [
      { caseId: "sumiu", passed: true, answer: "certa", failures: [] },
      { caseId: "a", passed: true, answer: "certa", failures: [] },
    ];
    expect(regradeResults(saved, [kase("a")], counting)).toEqual([
      { caseId: "sumiu", passed: false, answer: "certa", failures: ["caso não está mais no gabarito"] },
      { caseId: "a", passed: true, answer: "certa", failures: [] },
    ]);
    expect(calls).toBe(1);
  });

  it("erro salvo (sem resposta) continua sendo o mesmo erro", () => {
    const saved: EvalResult[] = [{ caseId: "a", passed: false, answer: "", failures: ["erro: HTTP 529"] }];
    expect(regradeResults(saved, [kase("a")], strict)).toEqual(saved);
  });
});

describe("reportFileName", () => {
  it("data ISO sem ':' nem '.' + .json", () => {
    expect(reportFileName(new Date("2026-11-18T14:05:09.123Z"))).toBe("2026-11-18T14-05-09-123Z.json");
  });
});
