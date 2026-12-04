import { SiteHeader } from "@/components/brand/site-header";
import { SiteFooter } from "@/components/brand/site-footer";
import { DONATE_URL } from "@/lib/ui/site";
import { GameGrid } from "@/components/catalog/game-grid";
import { listGames } from "@/lib/core/catalog";
import { getContainer } from "@/lib/server/container";

// Manuals are immutable per deploy: the catalog is generated at build time.
export const dynamic = "force-static";

export default async function CatalogPage() {
  const games = await listGames(getContainer().store);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
        <div className="mb-8 max-w-2xl space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Qual jogo está na mesa?</h1>
          <p className="text-muted-foreground">
            Escolha o jogo e pergunte qualquer regra. As respostas saem do manual oficial, com a
            seção e a página para você conferir.
          </p>
        </div>
        <GameGrid games={games} />
      </main>
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
