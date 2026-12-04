import { BookOpen } from "lucide-react";
import { useTranslations } from "next-intl";

/** Manual citation badge: short visible label, full source in the title and for screen readers. */
export function Citation({ source, label }: { source: string; label: string }) {
  const t = useTranslations("chat");
  const full = t("citation", { source });
  return (
    <span
      role="note"
      title={full}
      aria-label={full}
      className="mx-0.5 inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-accent/50 px-1.5 py-px align-baseline text-xs font-medium text-accent"
    >
      <BookOpen aria-hidden className="size-3" />
      {label}
    </span>
  );
}
