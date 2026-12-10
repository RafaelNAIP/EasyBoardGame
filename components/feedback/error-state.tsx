import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";

export interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry?: () => void;
  /** An extra action before "Tentar de novo" (V3: the chat's "Abrir chave e modelo"). */
  action?: { label: string; onClick: () => void };
}

const textButton =
  "min-h-11 rounded-md font-bold underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60";

/** V3 "Aviso na mesa": a notice with a red border; the actions are text buttons. */
export function ErrorState({ title, description, onRetry, action }: ErrorStateProps) {
  const t = useTranslations("feedback");
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl border border-destructive/60 bg-muted p-3">
      <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold text-destructive">{title}</p>
        {description && <p className="text-sm text-foreground">{description}</p>}
        {(action || onRetry) && (
          <div className="flex flex-wrap gap-x-4 text-sm">
            {action && (
              <button type="button" onClick={action.onClick} className={`${textButton} text-primary`}>
                {action.label}
              </button>
            )}
            {onRetry && (
              <button type="button" onClick={onRetry} className={`${textButton} text-foreground`}>
                {t("retry")}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
