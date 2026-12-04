import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

export interface TutorialStepProps {
  number: number;
  title: string;
  /** What to do in this step. */
  children: ReactNode;
  /** How to tell it worked. */
  check?: ReactNode;
}

/** One tutorial step: a numbered card. Goes inside an <ol>, which gives screen readers the order. */
export function TutorialStep({ number, title, children, check }: TutorialStepProps) {
  const t = useTranslations("tutorial");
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
            <strong className="font-semibold text-accent">{t("check")}</strong> {check}
          </p>
        )}
      </div>
    </li>
  );
}
