import { describe, expect, it } from "vitest";
import { answerStyleOf, chooseAnswerStyle } from "@/lib/server/answer-style";
import { posthogFlags } from "@/lib/server/flags";
import { chooseRetrieval, retrievalModeOf } from "@/lib/server/retrieval-mode";
import type { AnswerStyle } from "@/lib/core/prompt";
import type { Retriever } from "@/lib/core/retriever";

// Phase X, experiment 001: the answer_style flag (control | short_first) picks the system prompt per
// conversation. One PostHog call reads every flag; anything wrong → control, never an error.

const HOST = "https://eu.i.posthog.com";
const KEY = "phc_teste";

function fakeFetch(json: unknown) {
  const calls: Record<string, unknown>[] = [];
  const fn = (async (_url: string, init?: RequestInit) => {
    calls.push(JSON.parse(String(init?.body)));
    return new Response(JSON.stringify(json), { status: 200, headers: { "content-type": "application/json" } });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const both = {
  flags: {
    retrieval_mode: { enabled: true, variant: "rag" },
    answer_style: { enabled: true, variant: "short_first" },
  },
};

describe("posthogFlags", () => {
  it("uma chamada só lê as duas flags do mesmo visitante", async () => {
    const f = fakeFetch(both);
    const flags = posthogFlags({ host: HOST, key: KEY, fetch: f.fn });
    const map = await flags("anon_1");
    expect(retrievalModeOf(map)).toBe("rag");
    expect(answerStyleOf(map)).toBe("short_first");
    await flags("anon_1");
    expect(f.calls).toHaveLength(1);
  });

  it("PostHog fora → mapa vazio, sem erro", async () => {
    const failing = (async () => {
      throw new Error("rede");
    }) as unknown as typeof fetch;
    expect(await posthogFlags({ host: HOST, key: KEY, fetch: failing })("anon_1")).toEqual({});
  });
});

describe("answerStyleOf", () => {
  it.each([
    ["ligada com short_first", { answer_style: { enabled: true, variant: "short_first" } }, "short_first"],
    ["ligada com control", { answer_style: { enabled: true, variant: "control" } }, "control"],
    ["desligada, mesmo com short_first", { answer_style: { enabled: false, variant: "short_first" } }, "control"],
    ["variante desconhecida", { answer_style: { enabled: true, variant: "longo" } }, "control"],
    ["sem a flag", {}, "control"],
  ])("%s", (_name, map, style) => {
    expect(answerStyleOf(map)).toBe(style);
  });
});

function recordingFlag(style: AnswerStyle) {
  const ids: string[] = [];
  return { ids, flag: async (id: string) => (ids.push(id), style) };
}

describe("chooseAnswerStyle", () => {
  it("sem PostHog → control", async () => {
    expect(await chooseAnswerStyle({ secret: "s" }, "203.0.113.7", "sessao-aaaaaaaaaaaa")).toBe("control");
  });

  it("a flag decide, e recebe um id anônimo", async () => {
    const r = recordingFlag("short_first");
    expect(await chooseAnswerStyle({ flag: r.flag, secret: "s" }, "203.0.113.7", "sessao-aaaaaaaaaaaa")).toBe("short_first");
    expect(r.ids[0]).toMatch(/^anon_[0-9a-f]{32}$/);
  });

  it("ANSWER_STYLE fixa a variante (evals) e ignora a flag", async () => {
    const r = recordingFlag("control");
    expect(await chooseAnswerStyle({ flag: r.flag, forced: "short_first", secret: "s" }, "203.0.113.7", null)).toBe("short_first");
    expect(r.ids).toEqual([]);
  });

  it("mesma conversa → mesmo id que a retrieval_mode recebe (as duas flags veem o mesmo visitante)", async () => {
    const style = recordingFlag("control");
    const ids: string[] = [];
    const retriever: Retriever = { getContext: async () => [] };
    await chooseAnswerStyle({ flag: style.flag, secret: "s" }, "203.0.113.7", "sessao-aaaaaaaaaaaa");
    await chooseRetrieval(
      {
        full: retriever,
        rag: { retriever, limiter: { hit: async () => ({ allowed: true, retryAfterSeconds: 0 }) } },
        flag: async (id) => (ids.push(id), "full_context"),
        secret: "s",
      },
      "198.51.100.2",
      "Posso atirar?",
      "sessao-aaaaaaaaaaaa",
    );
    expect(style.ids[0]).toBe(ids[0]);
  });
});
