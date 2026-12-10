import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  action?: ReactNode;
  /** Decorative icon at the top of the card (V3). */
  icon?: LucideIcon;
}

/** V3 "Aviso na mesa": an empty state is a rule card with the orange spine. */
export function EmptyState({ title, description, action, icon: Icon }: EmptyStateProps) {
  return (
    <div
      data-empty-state
      className="relative flex flex-col items-start gap-2 rounded-2xl bg-card py-5 pr-5 pl-6 text-card-foreground shadow-piece"
    >
      <div data-spine aria-hidden="true" className="absolute inset-y-3 left-0 w-1.5 rounded-r-full bg-primary" />
      {Icon && <Icon aria-hidden="true" className="size-8 text-accent" />}
      <h2 className="text-lg font-extrabold">{title}</h2>
      {description && <p className="max-w-md text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
