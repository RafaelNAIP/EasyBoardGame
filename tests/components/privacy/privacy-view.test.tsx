import { describe, expect, it } from "vitest";
import { screen, within } from "@testing-library/react";
import meta, * as S from "@/components/privacy/privacy-view.stories";
import { REPO_URL } from "@/lib/ui/site";
import { renderStory } from "../../helpers/render-story";

// Phase M: privacy page. It says, in plain words, what leaves the browser: the key, the
// questions and the usage metrics (PostHog). It must match what the code does (no cookies,
// no IP, no question text in the metrics).
const sections = () => screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
const section = (name: string) => screen.getByRole("region", { name });

describe("PrivacyView", () => {
  it("título e as cinco seções, nesta ordem", async () => {
    await renderStory(S.Padrao, meta);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Privacidade");
    expect(sections()).toEqual([
      "Sua chave de API",
      "Suas perguntas",
      "Conta e favoritos (opcional)",
      "Métricas de uso",
      "Dúvidas",
    ]);
  });

  it("chave: fica só no navegador e o servidor não guarda", async () => {
    await renderStory(S.Padrao, meta);
    const key = section("Sua chave de API");
    expect(key).toHaveTextContent(/só neste navegador/);
    expect(key).toHaveTextContent(/não a guarda nem a registra/);
  });

  it("perguntas: vão ao provedor escolhido; a conversa não é guardada; aviso da cota grátis do Google", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/Anthropic, Google ou OpenAI/);
    expect(q).toHaveTextContent(/não guardamos a conversa/i);
    expect(q).toHaveTextContent(/cota grátis do Google/);
  });

  it("métricas: PostHog na União Europeia, sem cookies, sem IP, sem o texto das perguntas", async () => {
    await renderStory(S.Padrao, meta);
    const m = section("Métricas de uso");
    expect(m).toHaveTextContent(/PostHog/);
    expect(m).toHaveTextContent(/União Europeia/);
    expect(m).toHaveTextContent(/sem cookies/i);
    expect(m).toHaveTextContent(/sem guardar seu IP/);
    expect(m).toHaveTextContent(/sem o texto/);
  });

  // Phase C6: the login is optional and only keeps favorites; the text must match the code.
  it("introdução: o site se usa sem conta; a conta é opcional", async () => {
    await renderStory(S.Padrao, meta);
    const intro = screen.getByText(/Esta página diz o que sai do seu navegador/);
    expect(intro).toHaveTextContent(/sem conta/);
    expect(intro).toHaveTextContent(/opcional/);
    expect(intro).not.toHaveTextContent(/não tem conta nem login/);
  });

  it("conta: opcional, o que guardamos, cookie de sessão sem senha nem IP, e onde excluir", async () => {
    await renderStory(S.Padrao, meta);
    const c = section("Conta e favoritos (opcional)");
    expect(c).toHaveTextContent(/Google ou GitHub/);
    expect(c).toHaveTextContent(/nome, e-mail e o endereço da foto/);
    expect(c).toHaveTextContent(/favoritos/);
    expect(c).toHaveTextContent(/cookie de sessão/);
    expect(c).toHaveTextContent(/não guardamos senha, IP nem navegador/i);
    expect(c).toHaveTextContent(/apaga tudo/);
    expect(c).toHaveTextContent(/LGPD/);
    expect(within(c).getByRole("link", { name: "Sua conta" })).toHaveAttribute("href", "/pt-BR/conta");
  });

  it("dúvidas: link para o repositório, em nova aba", async () => {
    await renderStory(S.Padrao, meta);
    const link = within(section("Dúvidas")).getByRole("link");
    expect(link).toHaveAttribute("href", `${REPO_URL}/issues`);
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Privacy");
    expect(sections()).toEqual([
      "Your API key",
      "Your questions",
      "Account and favorites (optional)",
      "Usage metrics",
      "Questions?",
    ]);
    expect(section("Account and favorites (optional)")).toHaveTextContent(/session cookie/);
    expect(within(section("Account and favorites (optional)")).getByRole("link", { name: "Your account" })).toHaveAttribute(
      "href",
      "/en/conta",
    );
    expect(section("Usage metrics")).toHaveTextContent(/European Union/);
    expect(section("Usage metrics")).toHaveTextContent(/no cookies/i);
  });
});

// Stage 2 (RAG): for large manuals the question also goes to OpenAI, through the site's account, to find the
// parts of the manual. Checked against the code: only questionOf(history) plus the manual's terms goes in
// (chat-handler.ts), and the hourly counter keeps an HMAC of the IP (pg-rate-limiter.ts).
describe("PrivacyView · busca no manual (RAG)", () => {
  it("diz que a pergunta também pode ir para a OpenAI, o que não vai junto e para quem vale", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/jogos com manual grande/);
    expect(q).toHaveTextContent(/também pode ir para a OpenAI, pela conta do site/);
    expect(q).toHaveTextContent(/sem o resto da conversa, sem a sua chave e sem o seu IP/);
    expect(q).toHaveTextContent(/com a sua chave e no teste grátis/);
  });

  it("conta o limite de buscas por hora, com o IP só como código", async () => {
    await renderStory(S.Padrao, meta);
    expect(section("Suas perguntas")).toHaveTextContent(/60 buscas por hora.*código feito a partir do seu IP/);
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    const q = section("Your questions");
    expect(q).toHaveTextContent(/games with a large rulebook/);
    expect(q).toHaveTextContent(/may also go to OpenAI, through the site's account/);
    expect(q).toHaveTextContent(/without the rest of the conversation, your key or your IP/);
    expect(q).toHaveTextContent(/60 searches per hour/);
  });
});

// The search also gets the previous question (conversationSearchText), so the page says so.
describe("PrivacyView · busca numa conversa", () => {
  it("diz que vai também a pergunta anterior, nos dois idiomas", async () => {
    await renderStory(S.Padrao, meta);
    expect(section("Suas perguntas")).toHaveTextContent(/só essa pergunta e a anterior/);
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    expect(section("Your questions")).toHaveTextContent(/only that question and the one before it/i);
  });
});
