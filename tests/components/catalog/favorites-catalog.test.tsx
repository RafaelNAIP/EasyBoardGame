import { describe, expect, it, vi } from "vitest";
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/catalog/favorites-catalog.stories";
import {
  FavoritesError,
  type FavoritesClient,
  type FavoritesLoad,
} from "@/lib/ui/favorites-client";
import { announceSignedOut, type Account } from "@/lib/ui/account-client";
import { renderStory } from "../../helpers/render-story";

// Phase C5: the static catalog plus the favorites loaded in the browser.

function client(
  load: FavoritesLoad,
  over: Partial<FavoritesClient> = {},
): FavoritesClient {
  return {
    list: vi.fn(async () => load),
    add: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
    ...over,
  };
}

const allGames = () => screen.getByRole("list", { name: "Jogos disponíveis" });
const favorites = () => screen.queryByRole("list", { name: "Seus favoritos" });
const star = (name: string, scope: HTMLElement = allGames()) =>
  within(scope).getByRole("button", { name: `Favoritar ${name}` });

describe("FavoritesCatalog · carregar", () => {
  it("enquanto carrega: o catálogo aparece, sem estrelas", async () => {
    const c = client(
      { status: "ok", ids: [] },
      { list: vi.fn(() => new Promise<FavoritesLoad>(() => {})) },
    );
    await renderStory(S.ComFavoritos, meta, { client: c });
    expect(within(allGames()).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("login desligado no servidor: nenhum pedido (nem sessão nem favoritos), sem estrelas nem seção", async () => {
    const c = client({ status: "ok", ids: ["catan"] });
    const account = vi.fn(async (): Promise<Account> => ({ status: "signed-in", name: "Ana", image: null }));
    await renderStory(S.LoginDesligado, meta, { client: c, account });
    await new Promise((r) => setTimeout(r, 0));
    expect(account).not.toHaveBeenCalled();
    expect(c.list).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).toBeNull();
    expect(favorites()).toBeNull();
  });

  it("sessão indisponível (off): sem estrelas e sem pedir favoritos", async () => {
    const c = client({ status: "ok", ids: ["catan"] });
    await renderStory(S.ComFavoritos, meta, { client: c, account: vi.fn(async (): Promise<Account> => ({ status: "off" })) });
    await new Promise((r) => setTimeout(r, 0));
    expect(c.list).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).toBeNull();
  });


  it("com favoritos: seção 'Seus favoritos' no topo só com eles, e a estrela marcada nos dois lugares", async () => {
    await renderStory(S.ComFavoritos, meta);
    const fav = await screen.findByRole("list", { name: "Seus favoritos" });
    expect(
      within(fav)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["Catan"]);
    expect(
      screen.getByRole("heading", { name: "Seus favoritos" }),
    ).toBeInTheDocument();
    expect(
      fav.compareDocumentPosition(allGames()) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(star("Catan", fav)).toHaveAttribute("aria-pressed", "true");
    expect(star("Catan")).toHaveAttribute("aria-pressed", "true");
    expect(star("Azul")).toHaveAttribute("aria-pressed", "false");
  });

  it("os títulos dos cards na seção ficam um nível abaixo do título da seção", async () => {
    await renderStory(S.ComFavoritos, meta);
    const fav = await screen.findByRole("list", { name: "Seus favoritos" });
    expect(within(fav).getByRole("heading", { name: "Catan" }).tagName).toBe(
      "H3",
    );
  });

  it("seção na ordem da API (mais recente primeiro, não a do catálogo); favorito que saiu do catálogo não aparece", async () => {
    await renderStory(S.ComFavoritos, meta, {
      client: client({ status: "ok", ids: ["exemplo", "sumiu", "azul"] }),
    });
    const fav = await screen.findByRole("list", { name: "Seus favoritos" });
    expect(
      within(fav)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["Jogo de Exemplo", "Azul"]);
  });

  it("sem favoritos: sem seção, estrelas vazias", async () => {
    await renderStory(S.SemFavoritos, meta);
    expect(
      await screen.findByRole("button", { name: "Favoritar Azul" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(favorites()).toBeNull();
  });

  it("erro ao carregar: aviso, e o catálogo continua (sem estrelas)", async () => {
    await renderStory(S.ErroAoCarregar, meta);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Não deu para carregar seus favoritos agora. O catálogo continua aqui.",
    );
    expect(within(allGames()).getAllByRole("listitem")).toHaveLength(3);
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("FavoritesCatalog · estrela", () => {
  it("deslogado: a estrela pede o login e não chama a API", async () => {
    const c = client({ status: "ok", ids: [] });
    const onSignInRequest = vi.fn();
    await renderStory(S.Deslogado, meta, { client: c, onSignInRequest });
    await userEvent.click(
      await screen.findByRole("button", { name: "Favoritar Azul" }),
    );
    expect(onSignInRequest).toHaveBeenCalledOnce();
    expect(c.add).not.toHaveBeenCalled();
    // Signed out, the favorites are never asked for (a 401 would log an error in every visit).
    expect(c.list).not.toHaveBeenCalled();
  });

  it("favoritar marca na hora (antes da resposta) e põe o jogo no topo da seção", async () => {
    let finish!: () => void;
    const c = client(
      { status: "ok", ids: ["catan"] },
      { add: vi.fn(() => new Promise<void>((r) => (finish = r))) },
    );
    await renderStory(S.ComFavoritos, meta, { client: c });
    await screen.findByRole("list", { name: "Seus favoritos" });
    await userEvent.click(star("Azul"));
    expect(star("Azul")).toHaveAttribute("aria-pressed", "true");
    expect(
      within(favorites()!)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["Azul", "Catan"]);
    expect(c.add).toHaveBeenCalledExactlyOnceWith("azul");
    finish();
  });

  it("desfavoritar o último tira a seção e chama remove", async () => {
    const c = client({ status: "ok", ids: ["catan"] });
    await renderStory(S.ComFavoritos, meta, { client: c });
    await screen.findByRole("list", { name: "Seus favoritos" });
    await userEvent.click(star("Catan"));
    expect(star("Catan")).toHaveAttribute("aria-pressed", "false");
    expect(favorites()).toBeNull();
    expect(c.remove).toHaveBeenCalledExactlyOnceWith("catan");
  });

  it("API falhou: a estrela volta atrás e a mensagem do servidor aparece", async () => {
    const limit =
      "Você chegou ao limite de 100 favoritos. Tire algum para guardar outro.";
    const c = client(
      { status: "ok", ids: [] },
      {
        add: vi.fn(async () =>
          Promise.reject(new FavoritesError("too_many_favorites", limit)),
        ),
      },
    );
    await renderStory(S.SemFavoritos, meta, { client: c });
    await userEvent.click(
      await screen.findByRole("button", { name: "Favoritar Azul" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(limit);
    expect(star("Azul")).toHaveAttribute("aria-pressed", "false");
    expect(favorites()).toBeNull();
  });

  it("remover falhou: volta a ficar marcado e na seção", async () => {
    const c = client(
      { status: "ok", ids: ["catan"] },
      {
        remove: vi.fn(async () =>
          Promise.reject(new FavoritesError("network", "")),
        ),
      },
    );
    await renderStory(S.ComFavoritos, meta, { client: c });
    await screen.findByRole("list", { name: "Seus favoritos" });
    await userEvent.click(star("Catan"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não deu para salvar o favorito agora. Tente de novo.",
    );
    expect(star("Catan")).toHaveAttribute("aria-pressed", "true");
    expect(
      within(favorites()!)
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual(["Catan"]);
  });

  it("clique duplo enquanto salva: só um pedido", async () => {
    const c = client(
      { status: "ok", ids: [] },
      { add: vi.fn(() => new Promise<void>(() => {})) },
    );
    await renderStory(S.SemFavoritos, meta, { client: c });
    const s = await screen.findByRole("button", { name: "Favoritar Azul" });
    await userEvent.click(s);
    await userEvent.click(star("Azul"));
    expect(c.add).toHaveBeenCalledOnce();
    expect(c.remove).not.toHaveBeenCalled();
  });

  it("em inglês: 'Your favorites'", async () => {
    await renderStory(S.ComFavoritosEmIngles, meta);
    expect(
      await screen.findByRole("list", { name: "Your favorites" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "All games" }),
    ).toBeInTheDocument();
  });

  it("sair no cabeçalho: estrelas vazias e a seção some", async () => {
    await renderStory(S.ComFavoritos, meta);
    await screen.findByRole("list", { name: "Seus favoritos" });
    act(() => announceSignedOut());
    expect(favorites()).toBeNull();
    expect(star("Catan")).toHaveAttribute("aria-pressed", "false");
  });
});

describe("FavoritesCatalog · vindo do servidor (initial)", () => {
  it("favoritos vindos do servidor: a seção aparece já na primeira pintura, sem nenhum pedido", async () => {
    const c = client({ status: "ok", ids: [] });
    const account = vi.fn(async (): Promise<Account> => ({ status: "signed-out" }));
    await renderStory(S.ComFavoritos, meta, { client: c, account, initial: { status: "ok", ids: ["catan"] } });
    // No await on the list: it must be there on the first render.
    expect(within(favorites()!).getAllByRole("heading").map((h) => h.textContent)).toEqual(["Catan"]);
    expect(star("Catan")).toHaveAttribute("aria-pressed", "true");
    await new Promise((r) => setTimeout(r, 0));
    expect(account).not.toHaveBeenCalled();
    expect(c.list).not.toHaveBeenCalled();
  });

  it("deslogado vindo do servidor: estrelas na hora, sem pedido, e a estrela pede o login", async () => {
    const c = client({ status: "ok", ids: [] });
    const account = vi.fn(async (): Promise<Account> => ({ status: "signed-in", name: "Ana", image: null }));
    const onSignInRequest = vi.fn();
    await renderStory(S.ComFavoritos, meta, { client: c, account, onSignInRequest, initial: { status: "signed-out" } });
    expect(star("Catan")).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(star("Catan"));
    expect(onSignInRequest).toHaveBeenCalledOnce();
    expect(account).not.toHaveBeenCalled();
    expect(c.list).not.toHaveBeenCalled();
  });

  it("favoritar depois de vir do servidor continua chamando a API", async () => {
    const c = client({ status: "ok", ids: [] });
    await renderStory(S.ComFavoritos, meta, { client: c, initial: { status: "ok", ids: [] } });
    await userEvent.click(star("Catan"));
    expect(c.add).toHaveBeenCalledWith("catan");
    expect(within(favorites()!).getAllByRole("heading").map((h) => h.textContent)).toEqual(["Catan"]);
  });

  it("sair no cabeçalho depois de vir do servidor: a seção some", async () => {
    await renderStory(S.ComFavoritos, meta, { client: client({ status: "ok", ids: [] }), initial: { status: "ok", ids: ["catan"] } });
    expect(favorites()).not.toBeNull();
    act(() => announceSignedOut());
    expect(favorites()).toBeNull();
    expect(star("Catan")).toHaveAttribute("aria-pressed", "false");
  });
});
