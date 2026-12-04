import { REPO_URL } from "@/lib/ui/site";

export interface SiteFooterProps {
  /** Donation page. Absent = the "Apoie o projeto" link is hidden. */
  donateUrl?: string;
}

const linkClass =
  "inline-flex min-h-11 items-center rounded-md text-sm font-medium text-muted-foreground underline-offset-4 outline-none hover:text-foreground hover:underline focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** Site footer (catalog and tutorial): open-source repository and, if configured, donations. */
export function SiteFooter({ donateUrl }: SiteFooterProps) {
  return (
    <footer className="mt-auto border-t border-border/60 px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] md:px-6">
      <div className="mx-auto flex max-w-5xl flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Projeto" className="flex flex-wrap items-center gap-x-6">
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer" className={linkClass}>
            Código aberto no GitHub
          </a>
          {donateUrl && (
            <a href={donateUrl} target="_blank" rel="noopener noreferrer" className={linkClass}>
              Apoie o projeto
            </a>
          )}
        </nav>
        <p className="text-xs text-muted-foreground">
          Os manuais pertencem às editoras de cada jogo.
        </p>
      </div>
    </footer>
  );
}
