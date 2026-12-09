import { expect, test } from "./fixtures";
import ptBR from "../messages/pt-BR.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// Phase 12: switching the site language in the middle of the flow: catalog → game → back → switch
// → game again, with the right URL, <html lang> and texts at every step.

test("troca de idioma no meio do fluxo: catálogo → jogo → catálogo → English → jogo", async ({ page }) => {
  // Catalog in pt-BR, then the game.
  await page.goto("/pt-BR");
  await expect(page.getByRole("heading", { level: 1, name: ptBR.catalog.title })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await page.getByRole("link").filter({ has: page.getByRole("heading", { name: exemplo.name }) }).click();
  await expect(page).toHaveURL(/\/pt-BR\/jogo\/exemplo$/);
  await expect(page.getByRole("textbox", { name: ptBR.chat.input.label })).toBeVisible();
  await expect(page.getByRole("button", { name: ptBR.chat.keySettings })).toBeVisible();

  // Back to the catalog and switch to English (the switcher link is written in English).
  await page.getByRole("link", { name: ptBR.chat.back }).click();
  await expect(page).toHaveURL(/\/pt-BR$/);
  await page.getByRole("navigation", { name: ptBR.localeSwitcher.label }).getByRole("link", { name: en.localeSwitcher.names.en }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.getByRole("heading", { level: 1, name: en.catalog.title })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");

  // The game now comes in English, on the /en URL.
  await page.getByRole("link").filter({ has: page.getByRole("heading", { name: exemplo.name }) }).click();
  await expect(page).toHaveURL(/\/en\/jogo\/exemplo$/);
  await expect(page.getByRole("textbox", { name: en.chat.input.label })).toBeVisible();
  await expect(page.getByRole("button", { name: en.chat.keySettings })).toBeVisible();
  await expect(page.getByRole("textbox", { name: ptBR.chat.input.label })).toHaveCount(0);

  // The choice sticks: a visit with no language prefix goes to /en (NEXT_LOCALE cookie).
  await page.goto("/");
  await expect(page).toHaveURL(/\/en$/);

  // And back to Português the same way.
  await page.getByRole("navigation", { name: en.localeSwitcher.label }).getByRole("link", { name: ptBR.localeSwitcher.names["pt-BR"] }).click();
  await expect(page).toHaveURL(/\/pt-BR$/);
  await expect(page.getByRole("heading", { level: 1, name: ptBR.catalog.title })).toBeVisible();
});
