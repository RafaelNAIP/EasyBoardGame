import { test as base, expect } from "@playwright/test";
import ptBR from "../messages/pt-BR.json" with { type: "json" };
import en from "../messages/en.json" with { type: "json" };

/** The site languages the E2E covers, with the screen texts of each (never hardcoded in a spec). */
export const LOCALES = [
  { locale: "pt-BR", messages: ptBR },
  { locale: "en", messages: en },
] as const;

/** Fills a next-intl message template ("Fonte: {source}") with its values. */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_m, key: string) => values[key] ?? `{${key}}`);
}

interface Fixtures {
  /**
   * Console errors a test expects (e.g. the browser's "Failed to load resource" of a 401 in Phase
   * 12). Default: none. Set it with `test.use({ allowedConsoleErrors: [/…/] })`.
   */
  allowedConsoleErrors: RegExp[];
  /** Auto fixture: fails the test if the page logs a console error or throws an uncaught error. */
  failOnConsoleErrors: void;
}

/**
 * Every E2E test imports `test` from here: any `console.error` or uncaught page error (e.g. a
 * script blocked by the CSP of Phase 8) fails the test, with the messages in the failure.
 */
export const test = base.extend<Fixtures>({
  allowedConsoleErrors: [[], { option: true }],
  failOnConsoleErrors: [
    async ({ page, allowedConsoleErrors }, use) => {
      const errors: string[] = [];
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
      });
      page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
      await use();
      const unexpected = errors.filter((e) => !allowedConsoleErrors.some((re) => re.test(e)));
      expect(unexpected, "erros no console do navegador").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
