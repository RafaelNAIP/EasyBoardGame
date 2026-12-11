import { describe, expect, it, vi } from "vitest";
import { act, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/brand/account-button.stories";
import {
  requestSignIn,
  SIGNED_OUT,
  type Account,
  type AccountClient,
} from "@/lib/ui/account-client";
import { renderStory } from "../../helpers/render-story";

function client(over: Partial<AccountClient> = {}): AccountClient {
  return {
    load: vi.fn(async () => ({ status: "signed-out" as const })),
    signIn: vi.fn(async () => "https://github.com/login/oauth/authorize?x=1"),
    signOut: vi.fn(async () => {}),
    loadProfile: vi.fn(async () => ({ status: "off" as const })),
    deleteAccount: vi.fn(async () => {}),
    ...over,
  };
}

describe("AccountButton (menu ligado à API)", () => {
  it("nada aparece enquanto carrega; depois, 'Entrar'", async () => {
    let resolve!: (v: { status: "signed-out" }) => void;
    const c = client({
      load: vi.fn(() => new Promise<Account>((r) => (resolve = r))),
    });
    await renderStory(S.Deslogado, meta, { client: c });
    expect(screen.queryByRole("button")).toBeNull();
    resolve({ status: "signed-out" });
    expect(
      await screen.findByRole("button", { name: "Entrar" }),
    ).toBeInTheDocument();
    expect(c.load).toHaveBeenCalledOnce();
  });

  it("login desligado: nada aparece", async () => {
    await renderStory(S.LoginDesligado, meta);
    await new Promise((r) => setTimeout(r, 0));
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("entrar com GitHub: pede o endereço voltando para a página atual e navega até ele", async () => {
    const c = client();
    const navigate = vi.fn();
    window.history.replaceState(null, "", "/en/jogos/azul?x=1");
    await renderStory(S.Deslogado, meta, { client: c, navigate });
    await userEvent.click(
      await screen.findByRole("button", { name: "Entrar" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Entrar com GitHub" }),
    );
    expect(c.signIn).toHaveBeenCalledExactlyOnceWith(
      "github",
      "/en/jogos/azul?x=1",
    );
    expect(navigate).toHaveBeenCalledExactlyOnceWith(
      "https://github.com/login/oauth/authorize?x=1",
    );
    window.history.replaceState(null, "", "/");
  });

  it("falha ao entrar: alerta e não navega", async () => {
    const navigate = vi.fn();
    await renderStory(S.FalhaAoEntrar, meta, { navigate });
    await userEvent.click(
      await screen.findByRole("button", { name: "Entrar" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Entrar com Google" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não deu para entrar agora.",
    );
    expect(navigate).not.toHaveBeenCalled();
  });

  it("sair: chama a API e volta a mostrar 'Entrar'", async () => {
    const c = client({
      load: vi.fn(async () => ({
        status: "signed-in" as const,
        name: "Ana Lima",
        image: null,
      })),
    });
    await renderStory(S.Logado, meta, { client: c });
    await userEvent.click(
      await screen.findByRole("button", { name: "Conta de Ana Lima" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(c.signOut).toHaveBeenCalledOnce();
    expect(
      await screen.findByRole("button", { name: "Entrar" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Conta de Ana Lima" }),
    ).toBeNull();
  });

  it("falha ao sair: continua logado e mostra o alerta", async () => {
    await renderStory(S.FalhaAoSair, meta);
    await userEvent.click(
      await screen.findByRole("button", { name: "Conta de Ana Lima" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Sair" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Não deu para sair agora.",
    );
    expect(
      screen.getByRole("button", { name: "Conta de Ana Lima" }),
    ).toBeInTheDocument();
  });

  it("pedido de login (estrela sem login): abre a escolha e põe o foco no Google", async () => {
    await renderStory(S.Deslogado, meta);
    const trigger = await screen.findByRole("button", { name: "Entrar" });
    act(() => requestSignIn());
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("button", { name: "Entrar com Google" }),
    ).toHaveFocus();
  });

  it("pedido de login já logado: não abre nada", async () => {
    await renderStory(S.Logado, meta);
    const trigger = await screen.findByRole("button", {
      name: "Conta de Ana Lima",
    });
    act(() => requestSignIn());
    expect(trigger).toHaveAttribute("aria-expanded", "false");
  });

  it("sair avisa o resto da página (o catálogo tira as estrelas marcadas)", async () => {
    const heard = vi.fn();
    window.addEventListener(SIGNED_OUT, heard);
    try {
      await renderStory(S.Logado, meta);
      await userEvent.click(await screen.findByRole("button", { name: "Conta de Ana Lima" }));
      await userEvent.click(screen.getByRole("button", { name: "Sair" }));
      await screen.findByRole("button", { name: "Entrar" });
      expect(heard).toHaveBeenCalledOnce();
    } finally {
      window.removeEventListener(SIGNED_OUT, heard);
    }
  });

  it("falha ao sair não avisa ninguém", async () => {
    const heard = vi.fn();
    window.addEventListener(SIGNED_OUT, heard);
    try {
      await renderStory(S.FalhaAoSair, meta);
      await userEvent.click(await screen.findByRole("button", { name: "Conta de Ana Lima" }));
      await userEvent.click(screen.getByRole("button", { name: "Sair" }));
      await screen.findByRole("alert");
      expect(heard).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener(SIGNED_OUT, heard);
    }
  });
});

describe("AccountButton · conta vinda do servidor (initial)", () => {
  it("logado vindo do servidor: o avatar aparece na primeira pintura, sem pedir a sessão", async () => {
    const c = client();
    await renderStory(S.Deslogado, meta, { client: c, initial: { status: "signed-in", name: "Ana", image: null } });
    expect(screen.getByRole("button", { name: "Conta de Ana" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(c.load).not.toHaveBeenCalled();
  });

  it("deslogado vindo do servidor: 'Entrar' na hora, sem pedir a sessão", async () => {
    const c = client({ load: vi.fn(async (): Promise<Account> => ({ status: "signed-in", name: "Ana", image: null })) });
    await renderStory(S.Deslogado, meta, { client: c, initial: { status: "signed-out" } });
    expect(screen.getByRole("button", { name: "Entrar" })).toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 0));
    expect(c.load).not.toHaveBeenCalled();
  });
});
