import { headers } from "next/headers";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled, isPublicSite } from "@/lib/env";
import { SiteFooter } from "@/components/brand/site-footer";
import { InviteNotice } from "@/components/catalog/invite-notice";
import { DONATE_URL } from "@/lib/ui/site";
import { FavoritesCatalog } from "@/components/catalog/favorites-catalog";
import { listShowcaseGames } from "@/lib/core/catalog";
import { getInitialSessionDeps, getStore } from "@/lib/server/container";
import { loadInitialSession } from "@/lib/server/initial-session";
import type { Locale } from "@/i18n/routing";

export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: Locale }>;
  searchParams: Promise<{ convite?: string | string[] }>;
}) {
  const { locale } = await params;
  // Phase G4: /convite/<code> sends a failed link here with ?convite=invalido (never the code, never the reason).
  const inviteFailed = (await searchParams).convite === "invalido";
  setRequestLocale(locale);
  const t = await getTranslations("catalog");
  const games = await listShowcaseGames(getStore(), { publicSite: isPublicSite() });
  // Session and favorites read here, so the header and "Seus favoritos" arrive with the page.
  const initial = await loadInitialSession(
    await headers(),
    getInitialSessionDeps(),
    new Set(games.map((g) => g.id)),
  );

  return (
    <>
      <SiteHeader showAccount={isLoginEnabled()} initialAccount={initial?.account} />
      <main className="mx-auto w-full max-w-5xl px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
        {inviteFailed && <InviteNotice />}
        <div className="mb-8 max-w-2xl space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("intro")}</p>
        </div>
        {/* Without `initial` (login off or a failure), the stars load in the browser as in C5. */}
        <FavoritesCatalog games={games} loginEnabled={isLoginEnabled()} initial={initial?.favorites} />
      </main>
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
