import { LOCALES, expect, fill, test } from "./fixtures";
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// Phase 7.5 smoke: home → game → question → streamed answer with a page citation, in both
// languages, with no browser console error. The LLM is the fake model (E2E_FAKE_LLM=1, see
// playwright.config.ts and lib/llm/fake-model.ts); the game is the versioned example manual.

/** Source the fake model cites, as the citation badge shows it. */
const FAKE_SOURCE = "2. Preparação (p. 2)";
const FAKE_LABEL = "§2 · p. 2";

declare global {
  interface Window {
    /** Every text the last answer bubble showed while it was being written. */
    __answerSnapshots?: string[];
  }
}

for (const { locale, messages } of LOCALES) {
  test(`smoke ${locale}: home → jogo → pergunta → resposta em streaming com citação`, async ({ page }) => {
    // 1. Home: the catalog lists the example game.
    await page.goto(`/${locale}`);
    await expect(page.getByRole("heading", { level: 1, name: messages.catalog.title })).toBeVisible();
    const card = page.getByRole("heading", { name: exemplo.name }).getByRole("link");

    // 2. Open the game.
    await card.click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/jogo/${exemplo.id}$`));
    const input = page.getByRole("textbox", { name: messages.chat.input.label });
    await expect(input).toBeVisible();

    // Records every text the answer bubble shows, to prove it arrived in pieces (streaming).
    const assistantName = messages.chat.bubble.assistant;
    await page.evaluate((name) => {
      window.__answerSnapshots = [];
      new MutationObserver(() => {
        const bubbles = document.querySelectorAll(`article[aria-label="${CSS.escape(name)}"]`);
        const text = bubbles[bubbles.length - 1]?.textContent ?? "";
        const seen = window.__answerSnapshots!;
        if (text && seen[seen.length - 1] !== text) seen.push(text);
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    }, assistantName);

    // 3. Ask a question.
    await input.fill("Quantas moedas cada jogador recebe no começo?");
    const response = page.waitForResponse((r) => r.url().endsWith("/api/chat") && r.request().method() === "POST");
    await page.getByRole("button", { name: messages.chat.input.send }).click();
    const res = await response;
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("text/event-stream");

    // 4. The answer arrives with the page citation…
    const answer = page.getByRole("article", { name: assistantName }).last();
    const citation = answer.getByRole("note", { name: fill(messages.chat.citation, { source: FAKE_SOURCE }) });
    await expect(citation).toHaveText(FAKE_LABEL);
    await expect(answer).toContainText("Cada jogador recebe 5 cartas e 3 [moeda]");

    // …and it arrived in pieces: the bubble showed the start of the answer before the citation.
    const snapshots = await page.evaluate(() => window.__answerSnapshots ?? []);
    const partial = snapshots.filter((s) => s.includes("Cada jogador") && !s.includes(FAKE_LABEL));
    expect(partial.length, `textos vistos: ${JSON.stringify(snapshots)}`).toBeGreaterThan(1);

    // 5. No console error: checked by the failOnConsoleErrors fixture when the test ends.
  });
}

for (const { locale, messages } of LOCALES) {
  test(`recusa ${locale}: convite aparece após o stream e não envia outra pergunta`, async ({ page }) => {
    await page.goto(`/${locale}/jogo/${exemplo.id}`);
    let requests = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/chat") && request.method() === "POST") requests++;
    });
    const question = locale === "en" ? "Can I trade points for cards?" : "Posso trocar pontos por cartas?";
    const refusal = locale === "en" ? "I couldn't find this in the rulebook." : "Não encontrei isso no manual.";
    const hint = messages.chat.refusalInvitation;
    const input = page.getByRole("textbox", { name: messages.chat.input.label });
    await input.fill(question);
    await page.getByRole("button", { name: messages.chat.input.send }).click();
    await expect(page.getByRole("article", { name: messages.chat.bubble.assistant })).toContainText(refusal);
    await expect(page.getByText(hint, { exact: true })).toBeVisible();
    await expect(input).toHaveValue("");
    expect(requests).toEqual(1);
  });
}

// V3 "Gaveta": on the phone, "Adicionar um jogo" and the language live in the header's drawer;
// on the computer they stay in the bar. Runs in both projects (desktop and Pixel 7).
for (const { locale, messages } of LOCALES) {
  test(`cabeçalho ${locale}: no celular, idioma pela gaveta; no computador, na barra`, async ({ page, isMobile }) => {
    await page.goto(`/${locale}`);
    const banner = page.getByRole("banner");
    const menu = banner.getByRole("button", { name: messages.header.menu });
    const other = LOCALES.find((l) => l.locale !== locale)!;
    const otherName = messages.localeSwitcher.names[other.locale as keyof typeof messages.localeSwitcher.names];
    if (isMobile) {
      await expect(banner.getByRole("link", { name: messages.header.addGame })).toBeHidden();
      await menu.click();
      await expect(banner.getByRole("link", { name: messages.header.addGame })).toBeVisible();
      await banner.getByRole("group", { name: messages.localeSwitcher.label }).getByRole("link", { name: otherName }).click();
    } else {
      await expect(menu).toBeHidden();
      await expect(banner.getByRole("link", { name: messages.header.addGame })).toBeVisible();
      await page.getByRole("navigation", { name: messages.localeSwitcher.label }).getByRole("link", { name: otherName }).click();
    }
    await expect(page).toHaveURL(new RegExp(`/${other.locale}$`));
    await expect(page.getByRole("heading", { level: 1, name: other.messages.catalog.title })).toBeVisible();
  });
}
