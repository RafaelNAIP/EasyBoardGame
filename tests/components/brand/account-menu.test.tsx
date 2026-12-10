import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/brand/account-menu.stories";
import { renderStory } from "../../helpers/render-story";

describe("AccountMenu · deslogado", () => {
  it("mostra 'Entrar' fechado; ao clicar abre Google e GitHub", async () => {
    await renderStory(S.Deslogado, meta);
    const trigger = screen.getByRole("button", { name: "Entrar" });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Entrar com Google" }),
    ).toBeNull();

    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("group", { name: "Escolha como entrar" });
    expect(trigger).toHaveAttribute("aria-controls", panel.id);
    expect(
      within(panel)
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Entrar com Google", "Entrar com GitHub"]);
  });

  it.each([
    ["Entrar com Google", "google"],
    ["Entrar com GitHub", "github"],
  ])("'%s' chama onSignIn(%s)", async (label, provider) => {
    const onSignIn = vi.fn();
    await renderStory(S.Deslogado, meta, { onSignIn });
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await userEvent.click(screen.getByRole("button", { name: label }));
    expect(onSignIn).toHaveBeenCalledExactlyOnceWith(provider);
  });

  it("Esc fecha e devolve o foco ao botão", async () => {
    await renderStory(S.Deslogado, meta);
    const trigger = screen.getByRole("button", { name: "Entrar" });
    await userEvent.click(trigger);
    // Focus moves into the panel first, so the test proves Escape brings it back.
    await userEvent.tab();
    expect(
      screen.getByRole("button", { name: "Entrar com Google" }),
    ).toHaveFocus();
    await userEvent.keyboard("{Escape}");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("button", { name: "Entrar com Google" }),
    ).toBeNull();
    expect(trigger).toHaveFocus();
  });

  it("clicar fora fecha", async () => {
    await renderStory(S.Deslogado, meta);
    await userEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await userEvent.click(document.body);
    expect(
      screen.queryByRole("button", { name: "Entrar com Google" }),
    ).toBeNull();
  });

  it("erro ao entrar aparece como alerta", async () => {
    await renderStory(S.ErroAoEntrar, meta);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Não deu para entrar agora. Tente de novo.",
    );
  });

  it("sem erro não há alerta", async () => {
    await renderStory(S.Deslogado, meta);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});

describe("AccountMenu · logado", () => {
  it("botão com o nome da pessoa e a inicial; não carrega foto de fora", async () => {
    const { container } = await renderStory(S.Logado, meta);
    const trigger = screen.getByRole("button", { name: "Conta de Ana Lima" });
    expect(trigger).toHaveTextContent("A");
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("button", { name: "Entrar" })).toBeNull();
  });

  it("abre o menu com o nome e 'Sair', que chama onSignOut", async () => {
    const onSignOut = vi.fn();
    await renderStory(S.Logado, meta, { onSignOut });
    const trigger = screen.getByRole("button", { name: "Conta de Ana Lima" });
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByRole("group", { name: "Menu da conta" });
    expect(panel).toHaveTextContent("Ana Lima");
    await userEvent.click(within(panel).getByRole("button", { name: "Sair" }));
    expect(onSignOut).toHaveBeenCalledOnce();
  });

  it("nome vazio não quebra: inicial '?'", async () => {
    await renderStory(S.Logado, meta, {
      account: { status: "signed-in", name: "", image: null },
    });
    expect(screen.getByRole("button", { name: /Conta de/ })).toHaveTextContent(
      "?",
    );
  });
});

describe("AccountMenu · desligado e idiomas", () => {
  it("login desligado: não mostra nada", async () => {
    const { container } = await renderStory(S.LoginDesligado, meta);
    expect(screen.queryByRole("button")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("em inglês: 'Sign in' e as opções em inglês", async () => {
    await renderStory(S.DeslogadoEmIngles, meta);
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(
      screen.getByRole("button", { name: "Sign in with GitHub" }),
    ).toBeInTheDocument();
  });

  it("em inglês, logado: \"Ana Lima’s account\" e 'Sign out'", async () => {
    await renderStory(S.LogadoEmIngles, meta);
    await userEvent.click(
      screen.getByRole("button", { name: "Ana Lima’s account" }),
    );
    expect(
      screen.getByRole("button", { name: "Sign out" }),
    ).toBeInTheDocument();
  });
});

describe("AccountMenu · link da conta (C6)", () => {
  it("logado: o menu tem 'Sua conta' levando a /<idioma>/conta", async () => {
    await renderStory(S.Logado, meta);
    await userEvent.click(screen.getByRole("button", { name: "Conta de Ana Lima" }));
    const panel = screen.getByRole("group", { name: "Menu da conta" });
    expect(within(panel).getByRole("link", { name: "Sua conta" })).toHaveAttribute("href", "/pt-BR/conta");
  });

  it("em inglês: 'Your account' em /en/conta", async () => {
    await renderStory(S.LogadoEmIngles, meta);
    await userEvent.click(screen.getByRole("button", { name: "Ana Lima’s account" }));
    expect(screen.getByRole("link", { name: "Your account" })).toHaveAttribute("href", "/en/conta");
  });
});
