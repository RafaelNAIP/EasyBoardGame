import { afterEach, describe, expect, it, vi } from "vitest";
import { loadInitialSession, type InitialSessionDeps } from "@/lib/server/initial-session";
import { MemoryFavoritesStore } from "../../helpers/memory-favorites-store";

vi.mock("server-only", () => ({}));

// Catalog speed-up: the server reads the session and the favorites before sending the page, so
// the header and "Seus favoritos" arrive with it (no two requests from the browser afterwards).

const HEADERS = new Headers({ cookie: "better-auth.session_token=abc" });
const CATALOG = new Set(["catan", "azul", "exemplo"]);

function deps(over: Partial<InitialSessionDeps> = {}): InitialSessionDeps & { store: MemoryFavoritesStore } {
  return {
    session: vi.fn(async () => ({ user: { id: "u1", name: "Ana", email: "ana@x.com", image: "https://img/a.png" } })),
    store: new MemoryFavoritesStore(),
    ...over,
  } as InitialSessionDeps & { store: MemoryFavoritesStore };
}

afterEach(() => vi.restoreAllMocks());

describe("loadInitialSession", () => {
  it("login desligado (sem deps): undefined, a página fica como antes", async () => {
    expect(await loadInitialSession(HEADERS, null, CATALOG)).toBeUndefined();
  });

  it("passa os cabeçalhos do pedido para ler a sessão", async () => {
    const d = deps();
    await loadInitialSession(HEADERS, d, CATALOG);
    expect(d.session).toHaveBeenCalledWith(HEADERS);
  });

  it("sem sessão: deslogado no cabeçalho e no catálogo, sem consultar favoritos", async () => {
    const d = deps({ session: vi.fn(async () => null) });
    const list = vi.spyOn(d.store, "list");
    expect(await loadInitialSession(HEADERS, d, CATALOG)).toEqual({
      account: { status: "signed-out" },
      favorites: { status: "signed-out" },
    });
    expect(list).not.toHaveBeenCalled();
  });

  it("logado: nome e foto (nunca o e-mail) e os favoritos do mais recente ao mais antigo, só os do catálogo", async () => {
    const d = deps();
    await d.store.add("u1", "catan", new Date("2026-12-01"));
    await d.store.add("u1", "fora-do-catalogo", new Date("2026-12-03"));
    await d.store.add("u1", "azul", new Date("2026-12-02"));
    await d.store.add("outra-pessoa", "exemplo", new Date("2026-12-04"));
    expect(await loadInitialSession(HEADERS, d, CATALOG)).toEqual({
      account: { status: "signed-in", name: "Ana", image: "https://img/a.png" },
      favorites: { status: "ok", ids: ["azul", "catan"] },
    });
  });

  it("logado sem favoritos: lista vazia", async () => {
    expect((await loadInitialSession(HEADERS, deps(), CATALOG))?.favorites).toEqual({ status: "ok", ids: [] });
  });

  it("sessão sem nome nem foto: nome vazio e foto null", async () => {
    const d = deps({ session: vi.fn(async () => ({ user: { id: "u1", name: null, image: null } })) });
    expect((await loadInitialSession(HEADERS, d, CATALOG))?.account).toEqual({
      status: "signed-in",
      name: "",
      image: null,
    });
  });

  it("falha ao ler a sessão: undefined (o navegador tenta como antes) e o log só com o nome do erro", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps({ session: vi.fn(async () => { throw new TypeError("postgres://segredo@host"); }) });
    expect(await loadInitialSession(HEADERS, d, CATALOG)).toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain("segredo");
    expect(log).toHaveBeenCalledWith("[catalogo] sessão inicial falhou", "TypeError");
  });

  it("falha ao ler os favoritos: o cabeçalho já vem logado e os favoritos ficam para o navegador", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const d = deps();
    vi.spyOn(d.store, "list").mockRejectedValue(new Error("postgres://segredo@host"));
    expect(await loadInitialSession(HEADERS, d, CATALOG)).toEqual({
      account: { status: "signed-in", name: "Ana", image: "https://img/a.png" },
    });
    expect(JSON.stringify(log.mock.calls)).not.toContain("segredo");
    expect(log).toHaveBeenCalledWith("[catalogo] favoritos iniciais falharam", "Error");
  });
});
