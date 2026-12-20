import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import meta, * as S from "@/components/chat/chat-view.stories";
import { renderStory } from "../../helpers/render-story";

// Phase G3 "Fichas na mesa" on the chat screen. Without the `free` prop the screen is today's.

const keyField = () => screen.queryByLabelText(/^Sua chave da Anthropic/);
const question = () => screen.queryByRole("textbox", { name: "Sua pergunta" });

describe("ChatView · teste grátis", () => {
  it("sem chave e com o grátis: abre pronto para perguntar, sem o painel da chave, com as fichas acima do campo", async () => {
    await renderStory(S.GratisCincoFichas, meta);
    expect(keyField()).toBeNull();
    expect(question()).toBeInTheDocument();
    const tokens = screen.getByText("5 perguntas grátis hoje");
    expect(tokens.compareDocumentPosition(question()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("o botão de chave do cabeçalho continua e abre o painel", async () => {
    await renderStory(S.GratisCincoFichas, meta);
    await userEvent.click(screen.getByRole("button", { name: "Chave e modelo" }));
    expect(keyField()).toBeInTheDocument();
  });

  it("sem o grátis (sem o campo free), a tela é a de hoje: o painel da chave no estado vazio, sem fichas", async () => {
    await renderStory(S.SemChave, meta);
    expect(keyField()).toBeInTheDocument();
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
  });

  it("carregando o saldo: sem painel da chave e sem fichas, e já dá para escrever", async () => {
    await renderStory(S.GratisCarregando, meta);
    expect(keyField()).toBeNull();
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
    expect(question()).toBeInTheDocument();
  });

  it("com chave própria salva, nunca há fichas, mesmo que o saldo venha", async () => {
    await renderStory(S.Vazio, meta, { free: { state: "ready", limit: 5, questionsLeft: 3 } });
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
    expect(question()).toBeInTheDocument();
  });

  it("convite: o número ao lado", async () => {
    await renderStory(S.GratisConvite, meta);
    expect(screen.getByText("12 perguntas grátis hoje")).toBeInTheDocument();
  });

  it("limite: o cartão ocupa o lugar do campo e as fichas somem", async () => {
    await renderStory(S.GratisLimiteDaPessoa, meta);
    expect(question()).toBeNull();
    expect(screen.getByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    expect(screen.queryByText(/perguntas? grátis hoje/)).toBeNull();
    expect(keyField()).toBeNull();
  });

  it("o botão do cartão abre o painel da chave", async () => {
    await renderStory(S.GratisLimiteDaPessoa, meta);
    await userEvent.click(screen.getByRole("button", { name: "Continuar com minha chave" }));
    expect(keyField()).toBeInTheDocument();
  });

  it("no meio da conversa: a conversa continua visível, o cartão no lugar do campo e sem aviso de erro duplicado", async () => {
    await renderStory(S.GratisLimiteNaConversa, meta);
    expect(screen.getByText("e se o baralho acabar?")).toBeInTheDocument();
    expect(screen.getByText(/Comprar/, { selector: "strong" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Suas fichas de hoje acabaram" })).toBeInTheDocument();
    expect(question()).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("bloqueado, as sugestões não enviam nada", async () => {
    const onPick = vi.fn();
    await renderStory(S.GratisLimiteDaPessoa, meta, { onPick });
    const group = screen.getByRole("group", { name: "Sugestões de pergunta" });
    for (const b of within(group).getAllByRole("button")) {
      expect(b).toBeDisabled();
      await userEvent.click(b);
    }
    expect(onPick).not.toHaveBeenCalled();
  });

  it("livre, as sugestões enviam como sempre", async () => {
    const onPick = vi.fn();
    await renderStory(S.GratisCincoFichas, meta, { onPick });
    await userEvent.click(screen.getByRole("button", { name: "Como se vence?" }));
    expect(onPick).toHaveBeenCalledWith("Como se vence?");
  });

  it("limite do mês do site: cartão com a data", async () => {
    await renderStory(S.GratisLimiteDoMes, meta);
    expect(screen.getByRole("region", { name: "O teste grátis chegou ao limite do mês" })).toBeInTheDocument();
    expect(screen.getByText("Ele volta em 1 de janeiro.")).toBeInTheDocument();
  });

  it("teste grátis indisponível: aviso de erro com o atalho da chave, e o campo continua", async () => {
    await renderStory(S.GratisIndisponivel, meta);
    expect(screen.getByRole("alert")).toHaveTextContent("O teste grátis está indisponível agora");
    expect(question()).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Abrir chave e modelo" }));
    expect(keyField()).toBeInTheDocument();
  });

  it("em inglês", async () => {
    await renderStory(S.GratisTresFichasEmIngles, meta);
    expect(screen.getByText("3 free questions today")).toBeInTheDocument();
  });

  it("em inglês, o limite", async () => {
    await renderStory(S.GratisLimiteEmIngles, meta);
    expect(screen.getByRole("region", { name: "You're out of tokens for today" })).toBeInTheDocument();
  });
});

describe("ChatView · faixa do convite (G4)", () => {
  it("com o nome autorizado, a faixa aparece acima das fichas e do campo", async () => {
    await renderStory(S.GratisConviteComNome, meta);
    const band = screen.getByText("Acesso oferecido por Ludoteca Dado Certo");
    const tokens = screen.getByText("12 perguntas grátis hoje");
    expect(band.compareDocumentPosition(tokens) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(tokens.compareDocumentPosition(question()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("sem nome (a loja não autorizou), nada de faixa", async () => {
    await renderStory(S.GratisConvite, meta);
    expect(screen.queryByText(/Acesso oferecido por/)).toBeNull();
  });

  it("com chave própria salva ou no limite, a faixa some junto com as fichas", async () => {
    await renderStory(S.Vazio, meta, { free: { state: "ready", limit: 15, questionsLeft: 3, inviteName: "Loja" } });
    expect(screen.queryByText(/Acesso oferecido por/)).toBeNull();
    await renderStory(S.GratisLimiteDaPessoa, meta, { free: { state: "ready", limit: 15, questionsLeft: 0, inviteName: "Loja", block: { code: "free_person_limit" } } });
    expect(screen.queryByText(/Acesso oferecido por/)).toBeNull();
  });
});
