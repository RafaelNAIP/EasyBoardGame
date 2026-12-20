import { describe, expect, it } from "vitest";
import { screen } from "@testing-library/react";
import meta, * as S from "@/components/privacy/privacy-view.stories";
import { renderStory } from "../../helpers/render-story";

// Phase G3: the free test sends the question and the history to Anthropic through the site's account,
// and uses a cookie and counters. Each claim here is checked against the code (see the PR notes).
const section = (name: string) => screen.getByRole("region", { name });

describe("PrivacyView · teste grátis", () => {
  it("diz que a pergunta e o histórico vão para a Anthropic pela conta do site, só para quem usa sem chave", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/teste grátis/);
    expect(q).toHaveTextContent(/sua pergunta e o histórico desta conversa/);
    expect(q).toHaveTextContent(/até 12 mil caracteres/);
    expect(q).toHaveTextContent(/Anthropic pela conta do site/);
    expect(q).toHaveTextContent(/só para quem usa sem chave/);
  });

  it("explica o cookie rb_free (aleatório, assinado, 35 dias) e os contadores (só HMAC, apagados em 35 dias)", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/cookie chamado rb_free/);
    expect(q).toHaveTextContent(/número aleatório assinado/);
    expect(q).toHaveTextContent(/35 dias/);
    expect(q).toHaveTextContent(/HMAC/);
    expect(q).toHaveTextContent(/seu IP/);
    expect(q).toHaveTextContent(/apagado depois de 35 dias/);
    expect(q).toHaveTextContent(/não serve para publicidade/);
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    const q = section("Your questions");
    expect(q).toHaveTextContent(/free test/);
    expect(q).toHaveTextContent(/cookie called rb_free/);
    expect(q).toHaveTextContent(/only to people using the site without a key/);
  });
});
