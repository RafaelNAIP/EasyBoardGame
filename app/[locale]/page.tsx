import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/brand/site-header";
import { SiteFooter } from "@/components/brand/site-footer";
import { DONATE_URL } from "@/lib/ui/site";
import { GameGrid } from "@/components/catalog/game-grid";
import { listGames } from "@/lib/core/catalog";
import { getContainer } from "@/lib/server/container";
import type { Locale } from "@/i18n/routing";

// Manuals are immutable per deploy: the catalog is generated at build time (one per language).
export const dynamic = "force-static";

export default async function CatalogPage({ params }: { params: Promise<{ locale: Locale }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations("catalog");
  const games = await listGames(getContainer().store);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
        <div className="mb-8 max-w-2xl space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("intro")}</p>
        </div>
        <GameGrid games={games} />
      </main>
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
