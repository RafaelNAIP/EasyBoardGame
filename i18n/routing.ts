import { defineRouting } from "next-intl/routing";

/**
 * Site languages (Phase L). Both always carry a prefix (/pt-BR/..., /en/...); a visit without
 * one is redirected by the NEXT_LOCALE cookie (the switcher's choice) or, failing that, by the
 * browser's Accept-Language. Adding a language: put it here and create messages/<locale>.json.
 */
export const routing = defineRouting({
  locales: ["pt-BR", "en"],
  defaultLocale: "pt-BR",
  localePrefix: "always",
});

export type Locale = (typeof routing.locales)[number];
