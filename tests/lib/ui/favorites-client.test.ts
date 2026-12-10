import { beforeEach, describe, expect, it } from "vitest";
import {
  handleFavorites,
  type FavoritesDeps,
} from "@/lib/server/favorites-handler";
import { favoritesClient, FavoritesError } from "@/lib/ui/favorites-client";
import { MemoryFavoritesStore } from "../../helpers/memory-favorites-store";

// Phase C5: the browser side of /api/favoritos, run against the real handler (session faked).

const SITE = "https://easyboardgame.example";
let store: MemoryFavoritesStore;
let clock: number;

beforeEach(() => {
  store = new MemoryFavoritesStore();
  clock = 0;
});

function deps(user: string | null): FavoritesDeps {
  return {
    userId: async () => user,
    store,
    catalog: async () => new Set(["azul", "catan", "exemplo"]),
    siteOrigin: SITE,
    now: () => new Date(Date.UTC(2026, 11, 10, 12, clock++)),
  };
}

/** A browser on the site: same origin on every request; routes to the handler like app/api does. */
function browser(d: FavoritesDeps | null, locale: "pt-BR" | "en" = "pt-BR") {
  const seen: string[] = [];
  const fetchFn = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), SITE);
    seen.push(`${init?.method ?? "GET"} ${url.pathname}${url.search}`);
    const headers = new Headers(init?.headers);
    headers.set("origin", SITE);
    const id = url.pathname.match(/^\/api\/favoritos\/([^/]+)$/)?.[1];
    return handleFavorites(
      new Request(url, { ...init, headers }),
      d,
      id && decodeURIComponent(id),
    );
  };
  return { client: favoritesClient(locale, fetchFn as typeof fetch), seen };
}

describe("favoritesClient.list", () => {
  it("login desligado → off", async () => {
    expect(await browser(null).client.list()).toEqual({ status: "off" });
  });

  it("sem sessão → signed-out", async () => {
    expect(await browser(deps(null)).client.list()).toEqual({
      status: "signed-out",
    });
  });

  it("logado → ids, do mais recente ao mais antigo", async () => {
    const { client } = browser(deps("ana"));
    await client.add("catan");
    await client.add("azul");
    expect(await client.list()).toEqual({
      status: "ok",
      ids: ["azul", "catan"],
    });
  });

  it("erro do servidor ou de rede → error (não quebra o catálogo)", async () => {
    const broken = deps("ana");
    broken.store = {
      list: async () => Promise.reject(new Error("db down")),
      add: (u, g, d) => store.add(u, g, d),
      remove: (u, g) => store.remove(u, g),
    };
    const err = console.error;
    console.error = () => {};
    try {
      expect(await browser(broken).client.list()).toEqual({ status: "error" });
    } finally {
      console.error = err;
    }
    const offline = favoritesClient("pt-BR", (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    expect(await offline.list()).toEqual({ status: "error" });
  });

  it("pede no idioma do site e sem cache", async () => {
    const { client, seen } = browser(deps("ana"), "en");
    await client.list();
    expect(seen).toEqual(["GET /api/favoritos?locale=en"]);
  });
});

describe("favoritesClient.add / remove", () => {
  it("add guarda e remove tira", async () => {
    const { client, seen } = browser(deps("ana"));
    await client.add("azul");
    expect(await client.list()).toEqual({ status: "ok", ids: ["azul"] });
    await client.remove("azul");
    expect(await client.list()).toEqual({ status: "ok", ids: [] });
    expect(seen.filter((s) => !s.startsWith("GET"))).toEqual([
      "PUT /api/favoritos/azul?locale=pt-BR",
      "DELETE /api/favoritos/azul?locale=pt-BR",
    ]);
  });

  it("add de algo que já está lá não é erro", async () => {
    const { client } = browser(deps("ana"));
    await client.add("azul");
    await expect(client.add("azul")).resolves.toBeUndefined();
  });

  it("erro traz o código e a mensagem do servidor, no idioma pedido", async () => {
    const { client } = browser(deps("ana"), "en");
    const err = await client.add("nao-existe").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FavoritesError);
    expect((err as FavoritesError).code).toBe("game_not_found");
    expect((err as FavoritesError).message).toMatch(/[a-z]/);
    expect((err as FavoritesError).message).not.toMatch(/Jogo|jogo/);
  });

  it("sem sessão: add falha com not_signed_in", async () => {
    const err = await browser(deps(null))
      .client.add("azul")
      .catch((e: unknown) => e);
    expect((err as FavoritesError).code).toBe("not_signed_in");
  });

  it("rede caiu: erro com código network", async () => {
    const offline = favoritesClient("pt-BR", (async () => {
      throw new TypeError("Failed to fetch");
    }) as typeof fetch);
    const err = await offline.remove("azul").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FavoritesError);
    expect((err as FavoritesError).code).toBe("network");
  });

  it("id com caracteres especiais vai codificado na URL", async () => {
    const { client, seen } = browser(deps("ana"));
    await client.remove("a/b").catch(() => {});
    expect(seen).toEqual(["DELETE /api/favoritos/a%2Fb?locale=pt-BR"]);
  });
});
