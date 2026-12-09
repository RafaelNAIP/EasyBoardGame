import type { Page, TestInfo } from "@playwright/test";
import { LOCALES, expect, test } from "./fixtures";
import { STRICT_PORT } from "./servers";
import { MAX_QUESTION_CHARS } from "../lib/core/limits";
import { friendlyErrors } from "../lib/llm/friendly-errors";
import exemplo from "../manuais/exemplo/meta.json" with { type: "json" };

// Phase 12: friendly error screens, with the text from messages/*.json (title) and
// lib/llm/friendly-errors.ts (description), never typed here. They run on the strict server
// (playwright.config.ts): no server key, and 1 question per IP per hour. Each test gets its own
// client IP (x-forwarded-for), so the limit of one never leaks into another test.

// The browser logs every 4xx response as a console error.
const HTTP_ERROR_LOG = /Failed to load resource: the server responded with a status of 4\d\d/;

test.use({ baseURL: `http://localhost:${STRICT_PORT}`, allowedConsoleErrors: [HTTP_ERROR_LOG] });

let ipCounter = 0;
test.beforeEach(async ({ page }, testInfo: TestInfo) => {
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${testInfo.workerIndex}.${testInfo.retry}.${++ipCounter}` });
});

/** The error box of the chat (not Next's route announcer, which is also an alert). */
const errorAlert = (page: Page, title: string) => page.getByRole("alert").filter({ hasText: title });

/** Saves a (fictitious) key in the panel the empty chat shows when there is none. */
async function saveKey(page: Page, save: string, key: string) {
  await page.getByPlaceholder("sk-ant-…").fill(key);
  await page.getByRole("button", { name: save }).click();
}

for (const { locale, messages } of LOCALES) {
  const friendly = friendlyErrors(locale);

  test.describe(locale, () => {
    test(`${locale}: sem chave, a pergunta mostra o aviso de chave e não chega ao modelo`, async ({ page }) => {
      await page.goto(`/${locale}/jogo/${exemplo.id}`);
      await page.getByRole("textbox", { name: messages.chat.input.label }).fill("Como se vence?");
      const response = page.waitForResponse((r) => r.url().endsWith("/api/chat"));
      await page.getByRole("button", { name: messages.chat.input.send }).click();
      const res = await response;
      expect(res.status()).toBe(401);
      expect((await res.json()).code).toBe("missing_key");

      const alert = errorAlert(page, messages.chat.errorTitle);
      await expect(alert).toContainText(messages.chat.errorTitle);
      await expect(alert).toContainText(friendly.missingKey);
      // No answer bubble was written.
      await expect(page.getByRole("article", { name: messages.chat.bubble.assistant })).toHaveCount(0);
    });

    test(`${locale}: pergunta longa demais mostra o aviso de tamanho`, async ({ page }) => {
      await page.goto(`/${locale}/jogo/${exemplo.id}`);
      await saveKey(page, messages.keySettings.save, "e2e-fake-anthropic-key-0001");
      // The field itself stops typing and pasting at MAX_QUESTION_CHARS, so drop its maxlength to act
      // like a client that skips that check: the server must still refuse the question.
      const input = page.getByRole("textbox", { name: messages.chat.input.label });
      await input.evaluate((el) => el.removeAttribute("maxlength"));
      await input.fill("a".repeat(MAX_QUESTION_CHARS + 1));
      const response = page.waitForResponse((r) => r.url().endsWith("/api/chat"));
      await page.getByRole("button", { name: messages.chat.input.send }).click();
      const res = await response;
      expect(res.status()).toBe(400);
      expect((await res.json()).code).toBe("question_too_long");

      const alert = errorAlert(page, messages.chat.errorTitle);
      await expect(alert).toContainText(messages.chat.errorTitle);
      await expect(alert).toContainText(friendly.questionTooLong);
    });

    test(`${locale}: limite de perguntas por hora mostra o aviso de limite (429)`, async ({ page }) => {
      await page.goto(`/${locale}/jogo/${exemplo.id}`);
      await saveKey(page, messages.keySettings.save, "e2e-fake-anthropic-key-0002");
      const input = page.getByRole("textbox", { name: messages.chat.input.label });
      const send = page.getByRole("button", { name: messages.chat.input.send });

      // The 1st question is within the limit and gets its answer.
      await input.fill("Como se vence?");
      await send.click();
      await expect(page.getByRole("article", { name: messages.chat.bubble.assistant }).last()).toContainText(
        "Cada jogador recebe 5 cartas",
      );
      await expect(send).toBeVisible();

      // The 2nd one is over the limit.
      await input.fill("E como começa?");
      const response = page.waitForResponse((r) => r.url().endsWith("/api/chat"));
      await send.click();
      const res = await response;
      expect(res.status()).toBe(429);
      expect((await res.json()).code).toBe("too_many_questions");
      expect(Number(res.headers()["retry-after"])).toBeGreaterThan(0);

      const alert = errorAlert(page, messages.chat.errorTitle);
      await expect(alert).toContainText(messages.chat.errorTitle);
      await expect(alert).toContainText(friendly.tooManyQuestions);
    });
  });
}
