import { AlertTriangle } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export interface ErrorStateProps {
  title: string;
  description?: string;
  onRetry?: () => void;
}

export function ErrorState({ title, description, onRetry }: ErrorStateProps) {
  const t = useTranslations("feedback");
  return (
    <div role="alert" className="flex flex-col gap-3 rounded-xl border border-destructive/60 bg-muted p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-destructive" />
        <div className="flex flex-col gap-1">
          <p className="font-medium text-destructive">{title}</p>
          {description && <p className="text-sm text-foreground">{description}</p>}
        </div>
      </div>
      {onRetry && (
        <Button variant="outline" size="sm" className="self-start" onClick={onRetry}>
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
