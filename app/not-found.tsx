import Link from "next/link";
import { SiteHeader } from "@/components/brand/site-header";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl px-4 pt-12 md:px-6">
        <EmptyState
          title="Esse jogo não está no catálogo"
          description="Confira o endereço ou escolha um dos jogos disponíveis."
          action={
            <Button asChild>
              <Link href="/">Ver o catálogo</Link>
            </Button>
          }
        />
      </main>
    </>
  );
}
