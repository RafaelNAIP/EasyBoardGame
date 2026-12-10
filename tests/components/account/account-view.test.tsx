import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/account/account-view.stories";
import {
  AccountError,
  SIGNED_OUT,
  type AccountClient,
  type Profile,
} from "@/lib/ui/account-client";
import type { FavoritesClient, FavoritesLoad } from "@/lib/ui/favorites-client";
import { renderStory } from "../../helpers/render-story";

// Phase C6: the "Sua conta" page (what we keep, sign out, delete the account: LGPD).

const ANA: Profile = {
  status: "signed-in",
  name: "Ana Lima",
  email: "ana@exemplo.test",
  image: "https://img.test/ana.png",
};

function account(
  profile: Profile,
  over: Partial<AccountClient> = {},
): AccountClient {
  return {
    load: vi.fn(async () => ({ status: "off" as const })),
    loadProfile: vi.fn(async () => profile),
    signIn: vi.fn(async () => ""),
    signOut: vi.fn(async () => {}),
    deleteAccount: vi.fn(async () => {}),
    ...over,
  };
}
function favorites(load: FavoritesLoad): FavoritesClient {
  return {
    list: vi.fn(async () => load),
    add: vi.fn(async () => {}),
    remove: vi.fn(async () => {}),
  };
}

/** Listens for the page-wide "signed out" event during one test. */
function listenSignedOut() {
  const heard = vi.fn();
  window.addEventListener(SIGNED_OUT, heard);
  return { heard, stop: () => window.removeEventListener(SIGNED_OUT, heard) };
}

const stored = () => screen.getByRole("region", { name: "O que guardamos" });

describe("AccountView · logado", () => {
  it("título 'Sua conta' e o que guardamos: nome, e-mail, foto (sem mostrar) e favoritos", async () => {
    const { container } = await renderStory(S.Logado, meta);
    expect(
      screen.getByRole("heading", { level: 1, name: "Sua conta" }),
    ).toBeInTheDocument();
    const s = await screen.findByRole("region", { name: "O que guardamos" });
    expect(s).toHaveTextContent("Ana Lima");
    expect(s).toHaveTextContent("ana@exemplo.test");
    expect(s).toHaveTextContent(
      "o endereço da foto no Google ou GitHub (o site não a mostra)",
    );
    expect(await within(s).findByText("2 jogos")).toBeInTheDocument();
    expect(container.querySelector("img")).toBeNull();
  });

  it("sem foto e sem favoritos: 'nenhuma' e 'nenhum favorito'", async () => {
    await renderStory(S.SemFoto, meta);
    const s = await screen.findByRole("region", { name: "O que guardamos" });
    expect(within(s).getByText("nenhuma")).toBeInTheDocument();
    expect(await within(s).findByText("nenhum favorito")).toBeInTheDocument();
  });

  it("favoritos não carregaram: diz que não deu para contar", async () => {
    await renderStory(S.Logado, meta, {
      favorites: favorites({ status: "error" }),
    });
    expect(
      await screen.findByText("não deu para contar agora"),
    ).toBeInTheDocument();
  });

  it("Sair: chama a API, avisa a página e mostra o estado deslogado", async () => {
    const c = account(ANA);
    const { heard, stop } = listenSignedOut();
    try {
      await renderStory(S.Logado, meta, { client: c });
      await userEvent.click(
        await screen.findByRole("button", { name: "Sair" }),
      );
      expect(c.signOut).toHaveBeenCalledOnce();
      expect(heard).toHaveBeenCalledOnce();
      expect(await screen.findByText(/Você não entrou/)).toBeInTheDocument();
      expect(screen.queryByText("ana@exemplo.test")).toBeNull();
    } finally {
      stop();
    }
  });
});

describe("AccountView · excluir minha conta", () => {
  it("pede confirmação; Cancelar volta sem apagar", async () => {
    const c = account(ANA);
    await renderStory(S.Logado, meta, { client: c });
    await userEvent.click(
      await screen.findByRole("button", { name: "Excluir minha conta" }),
    );
    expect(
      screen.getByText(
        /Isso apaga para sempre seu nome, e-mail, foto, sessões e favoritos/,
      ),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(c.deleteAccount).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Excluir de vez" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Excluir minha conta" }),
    ).toHaveFocus();
  });

  it("ao confirmar, o foco vai para 'Cancelar' (a opção segura)", async () => {
    await renderStory(S.Logado, meta);
    await userEvent.click(
      await screen.findByRole("button", { name: "Excluir minha conta" }),
    );
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();
  });

  it("Excluir de vez: apaga, avisa a página, some com os dados e confirma", async () => {
    const c = account(ANA);
    const { heard, stop } = listenSignedOut();
    try {
      await renderStory(S.Logado, meta, { client: c });
      await userEvent.click(
        await screen.findByRole("button", { name: "Excluir minha conta" }),
      );
      await userEvent.click(
        screen.getByRole("button", { name: "Excluir de vez" }),
      );
      expect(c.deleteAccount).toHaveBeenCalledOnce();
      expect(await screen.findByRole("status")).toHaveTextContent(
        "Sua conta foi excluída. Nada seu ficou guardado.",
      );
      expect(heard).toHaveBeenCalledOnce();
      expect(screen.queryByText("ana@exemplo.test")).toBeNull();
      expect(
        screen.getByRole("link", { name: "Ver o catálogo" }),
      ).toHaveAttribute("href", "/pt-BR");
    } finally {
      stop();
    }
  });

  it("sessão antiga: pede para entrar de novo, com o botão Entrar, e a conta continua", async () => {
    const onSignInRequest = vi.fn();
    await renderStory(S.ExcluirPedeLoginRecente, meta, { onSignInRequest });
    await userEvent.click(
      await screen.findByRole("button", { name: "Excluir minha conta" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Excluir de vez" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Por segurança, entre de novo para excluir a conta",
    );
    await userEvent.click(
      within(screen.getByRole("alert")).getByRole("button", { name: "Entrar" }),
    );
    expect(onSignInRequest).toHaveBeenCalledOnce();
    expect(stored()).toHaveTextContent("ana@exemplo.test");
  });

  it("outra falha: mensagem genérica e a conta continua", async () => {
    const c = account(ANA, {
      deleteAccount: vi.fn(async () =>
        Promise.reject(new AccountError("failed")),
      ),
    });
    await renderStory(S.Logado, meta, { client: c });
    await userEvent.click(
      await screen.findByRole("button", { name: "Excluir minha conta" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Excluir de vez" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não deu para fazer isso agora. Tente de novo.",
    );
    expect(stored()).toHaveTextContent("Ana Lima");
  });
});

describe("AccountView · sem conta", () => {
  it("deslogado: convida a entrar e não pede favoritos", async () => {
    const f = favorites({ status: "ok", ids: [] });
    const onSignInRequest = vi.fn();
    await renderStory(S.Deslogado, meta, { favorites: f, onSignInRequest });
    expect(await screen.findByText(/Você não entrou/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(onSignInRequest).toHaveBeenCalledOnce();
    expect(f.list).not.toHaveBeenCalled();
  });

  it("login desligado: explica e não faz pedido nenhum", async () => {
    const c = account(ANA);
    const f = favorites({ status: "ok", ids: [] });
    await renderStory(S.LoginDesligado, meta, { client: c, favorites: f });
    expect(
      screen.getByText(/O login não está ligado neste site/),
    ).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(c.loadProfile).not.toHaveBeenCalled();
    expect(f.list).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("em inglês: 'Your account' e 'Delete my account'", async () => {
    await renderStory(S.LogadoEmIngles, meta);
    expect(
      screen.getByRole("heading", { level: 1, name: "Your account" }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole("button", { name: "Delete my account" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("2 games")).toBeInTheDocument();
  });
});
