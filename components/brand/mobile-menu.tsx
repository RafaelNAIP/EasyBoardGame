"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Globe, Menu, Plus, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

/**
 * V3 "Gaveta": on the phone, the header keeps the brand, the account and this menu button;
 * "Adicionar um jogo" and the language open in a drawer under the header. Hidden from md up,
 * where the bar shows them inline. Esc or picking a link closes it.
 */
export function MobileMenu() {
  const t = useTranslations("header");
  const tl = useTranslations("localeSwitcher");
  const current = useLocale();
  const pathname = usePathname();
  const id = useId();
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  const close = () => setOpen(false);
  const drawerId = `${id}-drawer`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={t("menu")}
        aria-expanded={open}
        aria-controls={open ? drawerId : undefined}
        onClick={() => setOpen((o) => !o)}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-foreground outline-none hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/60 md:hidden"
      >
        {open ? <X aria-hidden="true" className="size-6" /> : <Menu aria-hidden="true" className="size-6" />}
      </button>
      {open && (
        <div
          id={drawerId}
          className="absolute inset-x-0 top-full border-b border-border/60 bg-card px-4 pt-2 pb-4 text-card-foreground shadow-piece md:hidden"
        >
          <Link
            href="/tutorial"
            onClick={close}
            className="flex min-h-12 items-center gap-3 border-b border-border/40 font-bold outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            <Plus aria-hidden="true" className="size-5 text-accent" />
            {t("addGame")}
          </Link>
          <div role="group" aria-labelledby={`${id}-language`} className="flex min-h-12 items-center gap-3 font-bold">
            <Globe aria-hidden="true" className="size-5 text-accent" />
            <span id={`${id}-language`}>{tl("label")}</span>
            <span className="ml-auto flex rounded-xl bg-muted p-1 text-sm">
              {routing.locales.map((locale) =>
                locale === current ? (
                  <span
                    key={locale}
                    lang={locale}
                    aria-current="true"
                    className="flex min-h-9 items-center rounded-lg bg-primary px-3 text-primary-foreground"
                  >
                    {tl(`names.${locale}`)}
                  </span>
                ) : (
                  <Link
                    key={locale}
                    href={pathname}
                    locale={locale}
                    lang={locale}
                    hrefLang={locale}
                    onClick={close}
                    className="flex min-h-9 items-center rounded-lg px-3 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
                  >
                    {tl(`names.${locale}`)}
                  </Link>
                ),
              )}
            </span>
          </div>
        </div>
      )}
    </>
  );
}
