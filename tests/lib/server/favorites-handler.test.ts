import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_FAVORITES } from "@/lib/core/favorites";
import type { FavoritesStore } from "@/lib/core/ports";
import { handleFavorites, type FavoritesDeps } from "@/lib/server/favorites-handler";
import { MemoryFavoritesStore } from "../../helpers/memory-favorites-store";

// Phase C4: GET /api/favoritos, PUT and DELETE /api/favoritos/<gameId>, without Next.
// Session faked here; the real Better Auth session is checked in auth.test.ts.

const SITE = "https://easyboardgame.example";
const ANA = "user-ana";
const CATALOG = new Set(["azul", "catan", "exemplo"]);

let store: MemoryFavoritesStore;
let clock: number;

function deps(over: Partial<FavoritesDeps> = {}): FavoritesDeps {
  return {
    userId: async (req) => (req.headers.get("x-test-user") ?? null),
    store,
    catalog: async () => CATALOG,
    siteOrigin: SITE,
    now: () => new Date(Date.UTC(2026, 11, 10, 12, clock++)),
    ...over,
  };
}

function req(
  method: string,
  path = "/api/favoritos",
  { user = ANA, origin = method === "GET" ? undefined : SITE }: { user?: string | null; origin?: string | null } = {},
) {
  const headers: Record<string, string> = {};
  if (user) headers["x-test-user"] = user;
  if (origin) headers.origin = origin;
  return new Request(`${SITE}${path}`, { method, headers });
}

async function body(res: Response) {
  return res.json() as Promise<Record<string, unknown>>;
}

beforeEach(() => {
  store = new MemoryFavoritesStore();
  clock = 0;
});

describe("respostas sem cache", () => {
  it.each([
    ["GET", undefined],
    ["PUT", "azul"],
    ["DELETE", "azul"],
  ])("%s manda Cache-Control: no-store", async (method, id) => {
    const res = await handleFavorites(req(method, id ? `/api/favoritos/${id}` : undefined), deps(), id);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });

  it("até o erro de login desligado é no-store", async () => {
    const res = await handleFavorites(req("GET"), null);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});

describe("GET /api/favoritos", () => {
  it("lista os favoritos do mais recente para o mais antigo", async () => {
    await handleFavorites(req("PUT", "/api/favoritos/azul"), deps(), "azul");
    await handleFavorites(req("PUT", "/api/favoritos/exemplo"), deps(), "exemplo");
    const res = await handleFavorites(req("GET"), deps());
    expect(res.status).toBe(200);
    expect(await body(res)).toEqual({ favorites: ["exemplo", "azul"] });
  });

  it("sem favoritos devolve lista vazia", async () => {
    const res = await handleFavorites(req("GET"), deps());
    expect(await body(res)).toEqual({ favorites: [] });
  });

  it("jogo que saiu do catálogo some da lista", async () => {
    await store.add(ANA, "jogo-removido", new Date(0));
    await store.add(ANA, "azul", new Date(1));
    expect(await body(await handleFavorites(req("GET"), deps()))).toEqual({ favorites: ["azul"] });
  });

  it("GET não exige Origin (leitura)", async () => {
    const res = await handleFavorites(req("GET", undefined, { origin: null }), deps());
    expect(res.status).toBe(200);
  });
});

describe("PUT /api/favoritos/<gameId>", () => {
  it("favorita e responde added; de novo responde already", async () => {
    const first = await handleFavorites(req("PUT", "/api/favoritos/azul"), deps(), "azul");
    expect(first.status).toBe(200);
    expect(await body(first)).toEqual({ gameId: "azul", status: "added" });
    const again = await handleFavorites(req("PUT", "/api/favoritos/azul"), deps(), "azul");
    expect(await body(again)).toEqual({ gameId: "azul", status: "already" });
    expect((await store.list(ANA)).map((e) => e.gameId)).toEqual(["azul"]);
  });

  it("guarda com a data do relógio do servidor", async () => {
    await handleFavorites(req("PUT", "/api/favoritos/azul"), deps({ now: () => new Date(Date.UTC(2027, 0, 1)) }), "azul");
    expect(await store.list(ANA)).toEqual([{ gameId: "azul", createdAt: new Date(Date.UTC(2027, 0, 1)) }]);
  });

  it("jogo fora do catálogo: 404 game_not_found e nada salvo", async () => {
    const res = await handleFavorites(req("PUT", "/api/favoritos/nao-existe"), deps(), "nao-existe");
    expect(res.status).toBe(404);
    expect(await body(res)).toEqual({ code: "game_not_found", error: "Jogo não encontrado. Volte ao catálogo e escolha outro." });
    expect(await store.list(ANA)).toEqual([]);
  });

  it.each(["../azul", "Azul", "azul jogo", "", "a".repeat(200), "%2e%2e"])(
    "id inválido %j: 400 invalid_request sem consultar o catálogo",
    async (id) => {
      const catalog = vi.fn(async () => CATALOG);
      const res = await handleFavorites(req("PUT", "/api/favoritos/x"), deps({ catalog }), id);
      expect(res.status).toBe(400);
      expect((await body(res)).code).toBe("invalid_request");
      expect(catalog).not.toHaveBeenCalled();
      expect(await store.list(ANA)).toEqual([]);
    },
  );

  it(`no teto de ${MAX_FAVORITES}: 409 too_many_favorites`, async () => {
    const big = new Set(Array.from({ length: MAX_FAVORITES + 1 }, (_, i) => `jogo-${i}`));
    for (let i = 0; i < MAX_FAVORITES; i++) await store.add(ANA, `jogo-${i}`, new Date(i));
    const res = await handleFavorites(
      req("PUT", `/api/favoritos/jogo-${MAX_FAVORITES}`),
      deps({ catalog: async () => big }),
      `jogo-${MAX_FAVORITES}`,
    );
    expect(res.status).toBe(409);
    expect(await body(res)).toEqual({
      code: "too_many_favorites",
      error: `Você chegou ao limite de ${MAX_FAVORITES} favoritos. Tire algum para guardar outro.`,
    });
  });
});

describe("DELETE /api/favoritos/<gameId>", () => {
  it("remove e responde 204 sem corpo", async () => {
    await store.add(ANA, "azul", new Date(0));
    await store.add(ANA, "catan", new Date(1));
    const res = await handleFavorites(req("DELETE", "/api/favoritos/azul"), deps(), "azul");
    expect(res.status).toBe(204);
    expect(await res.text()).toBe("");
    expect((await store.list(ANA)).map((e) => e.gameId)).toEqual(["catan"]);
  });

  it("remover o que não está lá, ou jogo que saiu do catálogo, também é 204", async () => {
    await store.add(ANA, "jogo-removido", new Date(0));
    expect((await handleFavorites(req("DELETE", "/api/favoritos/azul"), deps(), "azul")).status).toBe(204);
    const gone = await handleFavorites(req("DELETE", "/api/favoritos/jogo-removido"), deps(), "jogo-removido");
    expect(gone.status).toBe(204);
    expect(await store.list(ANA)).toEqual([]);
  });

  it("id inválido: 400", async () => {
    const res = await handleFavorites(req("DELETE", "/api/favoritos/x"), deps(), "../azul");
    expect(res.status).toBe(400);
  });
});

describe("quem pode", () => {
  it.each([
    ["GET", undefined],
    ["PUT", "azul"],
    ["DELETE", "azul"],
  ])("%s sem sessão: 401 not_signed_in", async (method, id) => {
    const res = await handleFavorites(req(method, "/api/favoritos/x", { user: null }), deps(), id);
    expect(res.status).toBe(401);
    expect(await body(res)).toEqual({ code: "not_signed_in", error: "Entre com Google ou GitHub para usar os favoritos." });
  });

  it("cada pessoa só mexe nos próprios favoritos", async () => {
    await handleFavorites(req("PUT", "/api/favoritos/azul", { user: "user-bia" }), deps(), "azul");
    await handleFavorites(req("DELETE", "/api/favoritos/azul"), deps(), "azul");
    expect(await body(await handleFavorites(req("GET"), deps()))).toEqual({ favorites: [] });
    expect(await body(await handleFavorites(req("GET", undefined, { user: "user-bia" }), deps()))).toEqual({
      favorites: ["azul"],
    });
  });

  it.each([
    ["PUT", "https://site-malicioso.example"],
    ["DELETE", "https://site-malicioso.example"],
    ["PUT", null],
    ["DELETE", null],
    ["PUT", "https://easyboardgame.example.site-malicioso.example"],
    ["PUT", "http://easyboardgame.example"],
  ])("%s com Origin %s: 403 forbidden_origin e nada muda", async (method, origin) => {
    await store.add(ANA, "azul", new Date(0));
    const res = await handleFavorites(req(method, "/api/favoritos/catan", { origin }), deps(), method === "PUT" ? "catan" : "azul");
    expect(res.status).toBe(403);
    expect((await body(res)).code).toBe("forbidden_origin");
    expect((await store.list(ANA)).map((e) => e.gameId)).toEqual(["azul"]);
  });

  it("Origin errado é recusado antes de olhar a sessão", async () => {
    const userId = vi.fn(async () => ANA);
    await handleFavorites(req("PUT", "/api/favoritos/azul", { origin: "https://x.example" }), deps({ userId }), "azul");
    expect(userId).not.toHaveBeenCalled();
  });

  it.each(["GET", "PUT", "DELETE"])("%s com login desligado: 503 auth_disabled", async (method) => {
    const res = await handleFavorites(req(method), null, method === "GET" ? undefined : "azul");
    expect(res.status).toBe(503);
    expect((await body(res)).code).toBe("auth_disabled");
  });
});

describe("idioma das mensagens", () => {
  it("?locale=en devolve em inglês", async () => {
    const res = await handleFavorites(
      new Request(`${SITE}/api/favoritos?locale=en`, { method: "GET" }),
      deps(),
    );
    expect(await body(res)).toEqual({ code: "not_signed_in", error: "Sign in with Google or GitHub to use favorites." });
  });
});

describe("falhas do banco", () => {
  let errors: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    errors = vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => errors.mockRestore());

  it("erro do banco: 500 internal_error, e o log não leva a mensagem nem o usuário", async () => {
    const broken: FavoritesStore = {
      list: async () => {
        throw new Error("connection to postgresql://u:senha@h failed for user-ana");
      },
      add: async () => {},
      remove: async () => {},
    };
    const res = await handleFavorites(req("GET"), deps({ store: broken }));
    expect(res.status).toBe(500);
    expect(await body(res)).toEqual({ code: "internal_error", error: "Erro interno. Tente de novo em instantes." });
    const printed = errors.mock.calls.flat().map(String).join(" ");
    expect(printed).toContain("[api/favoritos]");
    expect(printed).not.toContain("senha");
    expect(printed).not.toContain(ANA);
  });
});
