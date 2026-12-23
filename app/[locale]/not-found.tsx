import { getTranslations } from "next-intl/server";
import { SearchX } from "lucide-react";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled, isPublicSite } from "@/lib/env";
import { EmptyState } from "@/components/feedback/empty-state";
import { GameGrid } from "@/components/catalog/game-grid";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import { listShowcaseGames } from "@/lib/core/catalog";
import { getStore } from "@/lib/server/container";

export default async function NotFound() {
  const t = await getTranslations("notFound");
  // V3 "Aviso na mesa": offer the catalog's games right here. A store failure must not turn the
  // 404 into a 500, so it just shows no list.
  const games = await listShowcaseGames(getStore(), { publicSite: isPublicSite() }).catch(() => []);
  return (
    <>
      <SiteHeader showAccount={isLoginEnabled()} />
      <main className="mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-8 pb-12 md:px-6 md:pt-12">
        <EmptyState
          icon={SearchX}
          title={t("title")}
          description={t("description")}
          action={
            <Button asChild>
              <Link href="/">{t("back")}</Link>
            </Button>
          }
        />
        {games.length > 0 && <GameGrid games={games} />}
      </main>
    </>
  );
}
