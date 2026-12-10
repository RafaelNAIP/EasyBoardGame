import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/brand/account-button.stories";
import type { Account, AccountClient } from "@/lib/ui/account-client";
import { renderStory } from "../../helpers/render-story";

function client(over: Partial<AccountClient> = {}): AccountClient {
  return {
    load: vi.fn(async () => ({ status: "signed-out" as const })),
    signIn: vi.fn(async () => "https://github.com/login/oauth/authorize?x=1"),
    signOut: vi.fn(async () => {}),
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
});
