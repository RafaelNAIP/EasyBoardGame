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

// Phase G4: the invite cookie and the 15-a-day limit. Each claim below is checked against the code:
//  - cookie rb_invite: lib/server/invite-cookie.ts (id signed, HttpOnly, Max-Age <= 35 days, never past the invite)
//  - 15 a day, no IP counter, the invite's own balance: lib/core/free-tier.ts (planFreeTier)
//  - checked on every question, deleted when it stops working: app/api/chat/route.ts, app/api/free/route.ts
//  - name only if the shop agreed: lib/core/invite.ts (inviteDisplayName)
describe("PrivacyView · convites (G4)", () => {
  it("explica o cookie rb_invite: identificador aleatório assinado (não o código do link), no máximo 35 dias e nunca além da validade", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/convite de uma loja ou comunidade/);
    expect(q).toHaveTextContent(/cookie chamado rb_invite/);
    expect(q).toHaveTextContent(/identificador aleatório do convite/);
    expect(q).toHaveTextContent(/não o código do link/);
    expect(q).toHaveTextContent(/até 35 dias/);
    expect(q).toHaveTextContent(/nunca além da validade do convite/);
  });

  it("diz o limite de 15 por dia, o saldo do próprio convite e que o IP não entra na conta", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/15 perguntas por dia/);
    expect(q).toHaveTextContent(/saldo mensal do próprio convite/);
    expect(q).toHaveTextContent(/seu IP não entra nos contadores/);
  });

  it("diz que o convite é conferido a cada pergunta, que o cookie é apagado quando ele deixa de valer e que o nome só aparece com autorização", async () => {
    await renderStory(S.Padrao, meta);
    const q = section("Suas perguntas");
    expect(q).toHaveTextContent(/confere o convite a cada pergunta/);
    expect(q).toHaveTextContent(/apaga o cookie/);
    expect(q).toHaveTextContent(/só se ela autorizou/);
  });

  it("em inglês", async () => {
    await renderStory(S.EmIngles, meta);
    const q = section("Your questions");
    expect(q).toHaveTextContent(/invite from a shop or community/);
    expect(q).toHaveTextContent(/cookie called rb_invite/);
    expect(q).toHaveTextContent(/random identifier of the invite/);
    expect(q).toHaveTextContent(/15 questions a day/);
    expect(q).toHaveTextContent(/never past the invite's expiry/);
    expect(q).toHaveTextContent(/checks the invite on every question/);
  });
});

describe("PrivacyView · chave própria é opcional (G5)", () => {
  it("fala da chave só para quem usa a própria", async () => {
    await renderStory(S.Padrao, meta);
    expect(section("Sua chave de API")).toHaveTextContent(/^Sua chave de API\s*Se você usa a sua própria chave, ela fica salva só neste navegador/);
  });
  it("as métricas dizem que contam os limites atingidos no teste grátis", async () => {
    await renderStory(S.Padrao, meta);
    expect(section("Métricas de uso")).toHaveTextContent(/limites atingidos no teste grátis/);
  });
});
