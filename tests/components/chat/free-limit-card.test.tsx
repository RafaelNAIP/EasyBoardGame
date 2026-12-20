import { describe, expect, it, vi } from "vitest";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/chat/free-limit-card.stories";
import { renderStory } from "../../helpers/render-story";

// Phase G3: the card that takes the field's place. The number comes from the limit; the date from the server.

describe("FreeLimitCard", () => {
  it("limite da pessoa: título, quando volta (com o número do limite) e o botão da chave", async () => {
    await renderStory(S.PessoaNoLimite, meta);
    expect(screen.getByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    expect(screen.getByText("Amanhã você ganha mais 5.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar com minha chave" })).toBeInTheDocument();
  });

  it("o número vem do limite, não é fixo (convite: 15)", async () => {
    await renderStory(S.PessoaComConvite, meta);
    expect(screen.getByText("Amanhã você ganha mais 15.")).toBeInTheDocument();
  });

  it("o botão chama onUseKey", async () => {
    const onUseKey = vi.fn();
    await renderStory(S.PessoaNoLimite, meta, { onUseKey });
    await userEvent.click(screen.getByRole("button", { name: "Continuar com minha chave" }));
    expect(onUseKey).toHaveBeenCalledTimes(1);
  });

  it("alvo de toque de 44 px", async () => {
    await renderStory(S.PessoaNoLimite, meta);
    expect(screen.getByRole("button", { name: "Continuar com minha chave" })).toHaveClass("min-h-11");
  });

  it("limite de IP: texto de conexão, não das fichas da pessoa", async () => {
    await renderStory(S.Conexao, meta);
    expect(screen.getByRole("region", { name: "Esta conexão já gastou as fichas de hoje" })).toBeInTheDocument();
    expect(screen.getByText("Muita gente perguntou pela mesma rede. O teste volta amanhã.")).toBeInTheDocument();
    expect(screen.queryByText(/Amanhã você ganha/)).toBeNull();
  });

  it("grupo no mês: diz o dia em que volta, no fuso de São Paulo", async () => {
    await renderStory(S.GrupoNoMes, meta);
    expect(screen.getByRole("region", { name: "As fichas deste mês acabaram" })).toBeInTheDocument();
    expect(screen.getByText("O teste grátis volta em 1 de janeiro.")).toBeInTheDocument();
  });

  it("a data é a de São Paulo, não a do navegador (02:30Z ainda é 31 de dezembro lá)", async () => {
    await renderStory(S.GrupoNoMes, meta, { resetsAt: "2027-01-01T02:30:00.000Z" });
    expect(screen.getByText("O teste grátis volta em 31 de dezembro.")).toBeInTheDocument();
  });

  it("site no dia: volta amanhã", async () => {
    await renderStory(S.SiteNoDia, meta);
    expect(screen.getByRole("region", { name: "O teste grátis chegou ao limite de hoje" })).toBeInTheDocument();
    expect(screen.getByText("Ele volta amanhã.")).toBeInTheDocument();
  });

  it("site no mês: com e sem a data", async () => {
    await renderStory(S.SiteNoMes, meta);
    expect(screen.getByText("Ele volta em 1 de janeiro.")).toBeInTheDocument();
  });

  it("site no mês sem data: não inventa dia", async () => {
    await renderStory(S.SiteNoMesSemData, meta);
    expect(screen.getByText("Ele volta no mês que vem.")).toBeInTheDocument();
  });

  it("conexão desconhecida e convite indisponível também oferecem a chave", async () => {
    await renderStory(S.ConexaoDesconhecida, meta);
    expect(screen.getByRole("region", { name: "O teste grátis não está disponível agora" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar com minha chave" })).toBeInTheDocument();
  });

  it("convite indisponível", async () => {
    await renderStory(S.ConviteIndisponivel, meta);
    expect(screen.getByRole("region", { name: "Este convite não está disponível" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continuar com minha chave" })).toBeInTheDocument();
  });

  it("em inglês", async () => {
    await renderStory(S.PessoaEmIngles, meta);
    expect(screen.getByRole("region", { name: "You're out of tokens for today" })).toBeInTheDocument();
    expect(screen.getByText("Tomorrow you get 5 more.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Continue with my own key" })).toBeInTheDocument();
  });

  it("em inglês, a data do mês", async () => {
    await renderStory(S.SiteNoMesEmIngles, meta);
    expect(screen.getByText("It comes back on January 1.")).toBeInTheDocument();
  });
});
