import { LOCALES, expect, fill, test } from "./fixtures";
import { LOGIN_PORT, PORT } from "./servers";
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// Phase C6 regression: with the login ON and nobody signed in, the site works as before (catalog,
// chat) and adds only the "Entrar" corner and the stars. No browser console error anywhere (the
// failOnConsoleErrors fixture): a signed-out visit must not ask for favorites (a 401 per visit).
// Nobody signs in here: the OAuth apps and the database are dummies (playwright.config.ts).
// Better Auth reads the database schema on its first call, and that database does not exist, so
// the browser gets Better Auth's own "nobody signed in" answer (200, null; checked against the real
// Better Auth in tests/lib/ui/account-client.test.ts). Everything else is the real server.

test.use({ baseURL: `http://localhost:${LOGIN_PORT}` });

test.beforeEach(async ({ page }) => {
  await page.route("**/api/auth/get-session", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: "null" }),
  );
});

const FAKE_LABEL = "§2 · p. 2";

for (const { locale, messages } of LOCALES) {
  test(`login ligado, sem entrar (${locale}): "Entrar" e estrelas no catálogo, e o chat responde`, async ({ page }) => {
    const favoritesRequests: string[] = [];
    page.on("request", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/favoritos")) favoritesRequests.push(r.url());
    });

    await page.goto(`/${locale}`);
    const banner = page.getByRole("banner");
    await expect(banner.getByRole("button", { name: messages.account.signIn })).toBeVisible();

    // The star of a signed-out visitor opens the sign-in choice instead of saving.
    const star = page.getByRole("button", { name: fill(messages.catalog.favorite, { game: exemplo.name }) });
    await expect(star).toHaveAttribute("aria-pressed", "false");
    await star.click();
    const choice = page.getByRole("group", { name: messages.account.signInChoices });
    await expect(choice).toBeVisible();
    await expect(choice.getByRole("button", { name: fill(messages.account.signInWith, { provider: "Google" }) })).toBeFocused();
    await page.keyboard.press("Escape");

    // The chat works without signing in.
    await page.getByRole("heading", { name: exemplo.name }).getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/jogo/${exemplo.id}$`));
    await page.getByRole("textbox", { name: messages.chat.input.label }).fill("Quantas moedas cada jogador recebe no começo?");
    await page.getByRole("button", { name: messages.chat.input.send }).click();
    const answer = page.getByRole("article", { name: messages.chat.bubble.assistant }).last();
    await expect(answer).toContainText(FAKE_LABEL);

    expect(favoritesRequests).toEqual([]);
  });

  test(`login ligado, sem entrar (${locale}): "Sua conta" convida a entrar`, async ({ page }) => {
    await page.goto(`/${locale}/conta`);
    await expect(page.getByRole("heading", { level: 1, name: messages.accountPage.title })).toBeVisible();
    await expect(page.getByText(messages.accountPage.signedOut)).toBeVisible();
    await expect(page.getByRole("main").getByRole("button", { name: messages.accountPage.signIn })).toBeVisible();
  });
}

test("login desligado: \"Sua conta\" explica e não mostra botões", async ({ page }) => {
  await page.goto(`http://localhost:${PORT}/pt-BR/conta`);
  const main = page.getByRole("main");
  await expect(main.getByText(/O login não está ligado neste site/)).toBeVisible();
  await expect(main.getByRole("button")).toHaveCount(0);
});
