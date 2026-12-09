import type { Page } from "@playwright/test";
import { LOCALES, expect, test } from "./fixtures";
import { LLM_PROVIDERS, type LlmProviderId } from "../lib/core/providers";
import { KEY_PLACEHOLDERS, PROVIDER_LABELS } from "../lib/ui/models";
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// Phase 12: the key panel on the full screen. For each provider: save a (fictitious) key, see that
// it is used by the next question, forget it, and check that localStorage lost the entry and the
// panel asks for the key again. Texts come from messages/*.json.

/** localStorage entry of each provider's key (lib/ui/key-storage.ts). */
const STORAGE_ENTRY: Record<LlmProviderId, string> = {
  anthropic: "ebg.anthropicKey",
  google: "ebg.googleKey",
  openai: "ebg.openaiKey",
};

/** Request header that carries the key (lib/core/api.ts). */
const KEY_HEADER = "x-llm-key";

const stored = (page: Page, entry: string) => page.evaluate((e) => window.localStorage.getItem(e), entry);

for (const { locale, messages } of LOCALES) {
  for (const provider of LLM_PROVIDERS) {
    test(`${locale}: chave ${provider} → salva, vale na pergunta, esquecida e o painel pede de novo`, async ({ page }) => {
      const key = `e2e-fake-${provider}-key-1234567890`;
      await page.goto(`/${locale}/jogo/${exemplo.id}`);

      // With no key, the empty chat shows the panel asking for one.
      const keyField = () => page.getByPlaceholder(KEY_PLACEHOLDERS[provider]);
      await page.getByRole("radio", { name: PROVIDER_LABELS[provider] }).check();
      await expect(page.getByRole("radio", { name: PROVIDER_LABELS[provider] })).toBeChecked();
      await expect(keyField()).toBeVisible();
      await expect(keyField()).toHaveValue("");
      expect(await stored(page, STORAGE_ENTRY[provider])).toBeNull();

      // Save: the panel shows it masked (never whole) and it lands in localStorage under its entry.
      await keyField().fill(key);
      await page.getByRole("button", { name: messages.keySettings.save }).click();
      // The empty chat stops asking for the key; the header button opens the panel with it masked.
      await expect(keyField()).toHaveCount(0);
      await page.getByRole("button", { name: messages.chat.keySettings }).click();
      await expect(page.getByText(messages.keySettings.saved)).toBeVisible();
      await expect(page.getByText(key)).toHaveCount(0);
      expect(await stored(page, STORAGE_ENTRY[provider])).toBe(key);
      // Only that provider's entry was written.
      for (const other of LLM_PROVIDERS.filter((p) => p !== provider)) {
        expect(await stored(page, STORAGE_ENTRY[other])).toBeNull();
      }

      // It is the key the next question is sent with, and the question works.
      await page.getByRole("textbox", { name: messages.chat.input.label }).fill("Como se vence?");
      const request = page.waitForRequest((r) => r.url().endsWith("/api/chat"));
      const response = page.waitForResponse((r) => r.url().endsWith("/api/chat"));
      await page.getByRole("button", { name: messages.chat.input.send }).click();
      expect((await request).headers()[KEY_HEADER]).toBe(key);
      expect((await response).status()).toBe(200);
      await expect(page.getByRole("article", { name: messages.chat.bubble.assistant }).last()).toContainText(
        "Cada jogador recebe 5 cartas",
      );

      // The key survives a reload (it is in this browser's storage)…
      await page.reload();
      await page.getByRole("button", { name: messages.chat.keySettings }).click();
      await expect(page.getByText(messages.keySettings.saved)).toBeVisible();

      // …until the user forgets it: entry gone and the panel asks for the key again.
      await page.getByRole("button", { name: messages.keySettings.forget }).click();
      expect(await stored(page, STORAGE_ENTRY[provider])).toBeNull();
      await expect(page.getByText(messages.keySettings.saved)).toHaveCount(0);
      await expect(keyField()).toBeVisible();
      await expect(keyField()).toHaveValue("");

      // Still gone after another reload (the chosen provider is remembered, so the panel asks for its key).
      await page.reload();
      expect(await stored(page, STORAGE_ENTRY[provider])).toBeNull();
      await expect(keyField()).toBeVisible();
    });
  }
}
