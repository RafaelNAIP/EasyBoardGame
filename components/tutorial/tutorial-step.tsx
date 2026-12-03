import type { ReactNode } from "react";

export interface TutorialStepProps {
  number: number;
  title: string;
  /** O que fazer neste passo. */
  children: ReactNode;
  /** Como saber que deu certo. */
  check?: ReactNode;
}

/** Um passo do tutorial: cartão numerado. Vai dentro de um <ol>, que dá a ordem ao leitor de tela. */
export function TutorialStep({ number, title, children, check }: TutorialStepProps) {
  return (
    <li className="flex gap-4 rounded-xl border border-border/60 bg-card p-4 text-card-foreground md:p-6">
      <span
        aria-hidden
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
      >
        {number}
      </span>
      <div className="min-w-0 flex-1 space-y-3">
        <h2 className="text-lg font-semibold tracking-tight">{title}</h2>
        <div className="space-y-3 text-sm leading-relaxed">{children}</div>
        {check && (
          <p className="text-sm text-muted-foreground">
            <strong className="font-semibold text-accent">Deu certo se:</strong> {check}
          </p>
        )}
      </div>
    </li>
  );
}
