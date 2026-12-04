import { useTranslations } from "next-intl";

export interface SuggestionChipsProps {
  suggestions: readonly string[];
  onPick: (text: string) => void;
}

/** First-question suggestions: one tap sends it. */
export function SuggestionChips({ suggestions, onPick }: SuggestionChipsProps) {
  const t = useTranslations("chat");
  return (
    <div role="group" aria-label={t("suggestionsLabel")} className="flex flex-wrap justify-center gap-2">
      {suggestions.map((s) => (
        <button
          key={s}
          type="button"
          onClick={() => onPick(s)}
          className="min-h-11 rounded-full border border-input px-4 py-2 text-sm text-foreground transition-colors outline-none hover:border-accent hover:text-accent focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          {s}
        </button>
      ))}
    </div>
  );
}
