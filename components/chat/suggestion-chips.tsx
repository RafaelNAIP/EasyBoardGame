import { ArrowUpRight } from "lucide-react";
import { useTranslations } from "next-intl";

export interface SuggestionChipsProps {
  suggestions: readonly string[];
  onPick: (text: string) => void;
  /** "chips" (default): round buttons side by side. "list": one per row (V3 "Fichas de regra"). */
  layout?: "chips" | "list";
}

/** First-question suggestions: one tap sends it. */
export function SuggestionChips({
  suggestions,
  onPick,
  layout = "chips",
}: SuggestionChipsProps) {
  const t = useTranslations("chat");
  const list = layout === "list";
  return (
    <div
      role="group"
      aria-label={t("suggestionsLabel")}
      className={
        list ? "flex flex-col gap-2" : "flex flex-wrap justify-center gap-2"
      }
    >
      {suggestions.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onPick(s)}
          className={
            list
              ? "flex min-h-11 w-full items-center justify-between gap-3 rounded-xl border border-border/60 px-4 py-3 text-left font-bold text-foreground transition-colors outline-none hover:border-accent hover:text-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
              : "min-h-11 rounded-full border border-input px-4 py-2 text-sm text-foreground transition-colors outline-none hover:border-accent hover:text-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
          }
        >
          {s}
          {list && (
            <ArrowUpRight aria-hidden className="size-4 shrink-0 text-accent" />
          )}
        </button>
      ))}
    </div>
  );
}
