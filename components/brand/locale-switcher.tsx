"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/**
 * Links to the same page in the other languages, each written in its own language
 * ("English", "Português") and marked with lang/hreflang. Following one makes the
 * middleware save the choice in the NEXT_LOCALE cookie.
 */
export function LocaleSwitcher({ className = "flex" }: { className?: string }) {
  const t = useTranslations("localeSwitcher");
  const current = useLocale();
  const pathname = usePathname();
  const others = routing.locales.filter((l) => l !== current);

  return (
    <nav aria-label={t("label")} className={`${className} items-center`}>
      {others.map((locale) => (
        <Link
          key={locale}
          href={pathname}
          locale={locale}
          lang={locale}
          hrefLang={locale}
          className="flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          {t(`names.${locale}`)}
        </Link>
      ))}
    </nav>
  );
}
