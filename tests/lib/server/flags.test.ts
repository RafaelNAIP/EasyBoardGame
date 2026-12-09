import { describe, expect, it } from "vitest";
import { anonymousVisitorId, posthogFlags } from "@/lib/server/flags";

// ---------- anonymousVisitorId: the lock of experiment 001 ----------
// PostHog picks the variant by this id. If the same visitor ever gets another id, experiment 001
// mixes variants. The expected values below were computed with the code of 2026-12-09 (before
// Phase 7) and written by hand: this test must NEVER change.

describe("anonymousVisitorId · valor fixo (trava do experimento 001)", () => {
  it("sessão conhecida + segredo conhecido → mesmo id de sempre", () => {
    expect(anonymousVisitorId("203.0.113.9", "sessao-0123456789abcdef", "segredo-fixo")).toBe(
      "anon_6347f6928fd6e4139ca6f635e0fa71a7",
    );
  });

  it("sem sessão: IP conhecido + segredo conhecido → mesmo id de sempre", () => {
    expect(anonymousVisitorId("203.0.113.9", null, "segredo-fixo")).toBe("anon_0db1094ed34fe59d4198059635dd9b9a");
  });

  it("sem sessão e sem IP: balde 'unknown' → mesmo id de sempre", () => {
    expect(anonymousVisitorId(null, null, "segredo-fixo")).toBe("anon_7e5b76034b7ca521d23880346d664960");
  });
});

// Moved here from retrieval-mode.test.ts when the route started computing the id once (Phase 7, M7):
// what the id is made of is anonymousVisitorId's job, no longer chooseRetrieval's.
describe("anonymousVisitorId · o que entra no id", () => {
  it("anônimo e estável: nunca contém o IP; mesmo IP → mesmo id; outro IP ou outro segredo → outro id", () => {
    const a = anonymousVisitorId("203.0.113.7", null, "s");
    expect(a).toMatch(/^anon_[0-9a-f]{32}$/);
    expect(a).not.toContain("203.0.113.7");
    expect(anonymousVisitorId("203.0.113.7", null, "s")).toBe(a);
    expect(anonymousVisitorId("198.51.100.2", null, "s")).not.toBe(a);
    expect(anonymousVisitorId("203.0.113.7", null, "outro")).not.toBe(a);
  });

  it("sem IP: id do balde 'unknown'", () => {
    expect(anonymousVisitorId(null, null, "s")).toBe(anonymousVisitorId("unknown", null, "s"));
  });

  it("mesma sessão em IPs diferentes → mesmo id (a conversa não troca de variante)", () => {
    expect(anonymousVisitorId("203.0.113.7", "sessao-aaaaaaaaaaaa", "s")).toBe(
      anonymousVisitorId("198.51.100.2", "sessao-aaaaaaaaaaaa", "s"),
    );
  });

  it("sessões diferentes no mesmo IP → ids diferentes", () => {
    expect(anonymousVisitorId("203.0.113.7", "sessao-aaaaaaaaaaaa", "s")).not.toBe(
      anonymousVisitorId("203.0.113.7", "sessao-bbbbbbbbbbbb", "s"),
    );
  });

  it("nem a sessão nem o IP aparecem, e sessão 'x' não colide com IP 'x'", () => {
    const bySession = anonymousVisitorId("203.0.113.7", "203.0.113.7", "s");
    expect(bySession).toMatch(/^anon_[0-9a-f]{32}$/);
    expect(bySession).not.toContain("203.0.113.7");
    expect(bySession).not.toBe(anonymousVisitorId("203.0.113.7", null, "s"));
  });
});

// ---------- posthogFlags cache (A3): bounded in size and in time ----------

/** Fake PostHog: counts calls per distinct id; every answer carries the call number. */
function countingFetch() {
  const calls: string[] = [];
  const fn = async (_url: string | URL | Request, init?: RequestInit) => {
    const { distinct_id } = JSON.parse(String(init?.body)) as { distinct_id: string };
    calls.push(distinct_id);
    return new Response(JSON.stringify({ flags: { n: { enabled: true, variant: String(calls.length) } } }));
  };
  return { calls, fn: fn as typeof fetch };
}

describe("posthogFlags · cache", () => {
  it("acerto de cache: o mesmo visitante dentro do prazo não chama o PostHog de novo", async () => {
    const f = countingFetch();
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => 0 });
    const first = await flags("anon_a");
    expect(await flags("anon_a")).toEqual(first);
    expect(f.calls).toEqual(["anon_a"]);
  });

  it("limite de tamanho: com maxEntries 2, o 3º visitante expulsa o 1º (o mais antigo)", async () => {
    const f = countingFetch();
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => 0, maxEntries: 2 });
    await flags("anon_a");
    await flags("anon_b");
    await flags("anon_c");
    // b and c are still cached; a was evicted and asks PostHog again.
    await flags("anon_b");
    await flags("anon_c");
    expect(f.calls).toEqual(["anon_a", "anon_b", "anon_c"]);
    await flags("anon_a");
    expect(f.calls).toEqual(["anon_a", "anon_b", "anon_c", "anon_a"]);
  });

  it("quem acabou de ser lido não é o próximo a sair (LRU)", async () => {
    const f = countingFetch();
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => 0, maxEntries: 2 });
    await flags("anon_a");
    await flags("anon_b");
    await flags("anon_a"); // hit: a becomes the most recent
    await flags("anon_c"); // evicts b, not a
    await flags("anon_a");
    expect(f.calls).toEqual(["anon_a", "anon_b", "anon_c"]);
    await flags("anon_b");
    expect(f.calls).toEqual(["anon_a", "anon_b", "anon_c", "anon_b"]);
  });

  it("o cache nunca passa do limite, mesmo com muitos visitantes", async () => {
    const f = countingFetch();
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => 0, maxEntries: 3 });
    for (let i = 0; i < 50; i++) await flags(`anon_${i}`);
    // Only the last 3 are still cached: asking for all 50 again (newest first) costs 47 calls.
    for (let i = 49; i >= 0; i--) await flags(`anon_${i}`);
    expect(f.calls).toHaveLength(50 + 47);
  });

  it("entrada expirada é refeita (pergunta ao PostHog de novo) e devolve a resposta nova", async () => {
    const f = countingFetch();
    let t = 0;
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => t, cacheMs: 1000 });
    expect(await flags("anon_a")).toEqual({ n: { enabled: true, variant: "1" } });
    t = 999;
    expect(await flags("anon_a")).toEqual({ n: { enabled: true, variant: "1" } });
    t = 1000;
    expect(await flags("anon_a")).toEqual({ n: { enabled: true, variant: "2" } });
    expect(f.calls).toEqual(["anon_a", "anon_a"]);
  });

  it("entradas expiradas saem ao gravar: não ocupam lugar de visitante ativo", async () => {
    const f = countingFetch();
    let t = 0;
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => t, cacheMs: 1000, maxEntries: 2 });
    await flags("anon_old"); // expires at 1000
    t = 500;
    await flags("anon_b"); // expires at 1500
    t = 1200;
    await flags("anon_c"); // anon_old is expired: it goes, anon_b stays
    await flags("anon_b");
    expect(f.calls).toEqual(["anon_old", "anon_b", "anon_c"]);
  });

  it("sem maxEntries o padrão segura 5000 visitantes e expulsa o 5001º mais antigo", async () => {
    const f = countingFetch();
    const flags = posthogFlags({ host: "h", key: "k", fetch: f.fn, now: () => 0 });
    for (let i = 0; i <= 5000; i++) await flags(`anon_${i}`);
    await flags("anon_5000");
    await flags("anon_1");
    expect(f.calls).toHaveLength(5001);
    await flags("anon_0");
    expect(f.calls).toHaveLength(5002);
  });
});
