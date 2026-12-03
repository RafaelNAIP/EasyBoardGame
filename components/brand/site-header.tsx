import Link from "next/link";
import type { ReactNode } from "react";
import { Dices } from "lucide-react";

export interface SiteHeaderProps {
  /** Lado direito do cabeçalho: reservado para a conta do usuário (login, ver PLANO). */
  actions?: ReactNode;
}

/**
 * Cabeçalho com a marca. O nome do produto na UI é EasyBoardGame (o projeto é RuleBot).
 * Ocupa a largura toda: a marca fica no canto esquerdo e as ações no direito,
 * independente da coluna centralizada do conteúdo.
 */
export function SiteHeader({ actions }: SiteHeaderProps) {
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
        <nav aria-label="Site" className="ml-auto flex items-center gap-2">
          <Link
            href="/tutorial"
            className="flex min-h-11 items-center rounded-md px-2 text-sm font-medium text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/60"
          >
            Adicionar um jogo
          </Link>
          {actions}
        </nav>
      </div>
    </header>
  );
}
