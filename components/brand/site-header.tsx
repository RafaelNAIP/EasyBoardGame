import type { ReactNode } from "react";
import type { Account } from "@/lib/ui/account-client";
import { Dices } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { AccountButton } from "./account-button";
import { LocaleSwitcher } from "./locale-switcher";
import { MobileMenu } from "./mobile-menu";

export interface SiteHeaderProps {
  /** Right side of the header. Defaults to the account corner (sign in / menu, phase C5). */
  actions?: ReactNode;
  /** Shows the account corner (sign in / menu, phase C5). Only with the login on: off, it would
   * ask /api/auth on every visit and get a 503. */
  showAccount?: boolean;
  /** Who is signed in, when the page read it on the server (no request from the browser). */
  initialAccount?: Account;
}

/**
 * Header with the brand. The product name in the UI is EasyBoardGame (the project is RuleBot).
 * Spans the full width: the brand sits on the left and the actions on the right,
 * regardless of the centered content column. V3 "Gaveta": on the phone, "Adicionar um jogo" and
 * the language move to the MobileMenu drawer, so the account corner always fits.
 */
export function SiteHeader({ actions, showAccount = false, initialAccount }: SiteHeaderProps) {
  const t = useTranslations("header");
  return (
    <header className="sticky top-0 z-10 border-b border-border/60 bg-background/90 backdrop-blur pt-[env(safe-area-inset-top)]">
      <div className="flex h-14 w-full items-center gap-4 px-4 md:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-md text-lg font-semibold tracking-tight outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          <Dices aria-hidden className="size-6 text-primary" />
          <span>
            Easy<span className="text-primary">BoardGame</span>
          </span>
        </Link>
        <nav aria-label={t("nav")} className="ml-auto flex items-center gap-1 md:gap-2">
          <Link
            href="/tutorial"
            className="hidden min-h-11 items-center rounded-md px-2 text-sm font-medium text-muted-foreground md:flex transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            {t("addGame")}
          </Link>
          <LocaleSwitcher className="hidden md:flex" />
          {showAccount && <AccountButton initial={initialAccount} />}
          {actions}
          <MobileMenu />
        </nav>
      </div>
    </header>
  );
}
