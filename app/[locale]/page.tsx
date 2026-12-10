import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled } from "@/lib/env";
import { SiteFooter } from "@/components/brand/site-footer";
import { DONATE_URL } from "@/lib/ui/site";
import { FavoritesCatalog } from "@/components/catalog/favorites-catalog";
import { listGames } from "@/lib/core/catalog";
import { getStore } from "@/lib/server/container";
import type { Locale } from "@/i18n/routing";

export default async function CatalogPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("catalog");
  const games = await listGames(getStore());

  return (
    <>
      <SiteHeader showAccount={isLoginEnabled()} />
      <main className="mx-auto w-full max-w-5xl px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
        <div className="mb-8 max-w-2xl space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("intro")}</p>
        </div>
        {/* Stars and "Seus favoritos" load in the browser (phase C5); the list itself is server-rendered. */}
        <FavoritesCatalog games={games} loginEnabled={isLoginEnabled()} />
      </main>
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
