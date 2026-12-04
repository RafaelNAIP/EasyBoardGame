import type { routing } from "./routing";
import type messages from "../messages/pt-BR.json";

// Typed keys and locales: t("chat.bakc") is a type error. pt-BR is the reference catalog.
declare module "next-intl" {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
