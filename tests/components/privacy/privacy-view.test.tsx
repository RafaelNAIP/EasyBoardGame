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
  it("título e as quatro seções, nesta ordem", async () => {
    await renderStory(S.Padrao, meta);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Privacidade");
    expect(sections()).toEqual(["Sua chave de API", "Suas perguntas", "Métricas de uso", "Dúvidas"]);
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
    expect(sections()).toEqual(["Your API key", "Your questions", "Usage metrics", "Questions?"]);
    expect(section("Usage metrics")).toHaveTextContent(/European Union/);
    expect(section("Usage metrics")).toHaveTextContent(/no cookies/i);
  });
});
