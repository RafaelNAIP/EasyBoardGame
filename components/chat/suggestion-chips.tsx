export const DEFAULT_SUGGESTIONS = [
  "Me ensina a jogar do zero",
  "Como funciona um turno?",
  "Como se vence?",
] as const;

export interface SuggestionChipsProps {
  suggestions: readonly string[];
  onPick: (text: string) => void;
}

/** Sugestões de primeira pergunta: um toque já envia. */
export function SuggestionChips({ suggestions, onPick }: SuggestionChipsProps) {
  return (
    <div role="group" aria-label="Sugestões de pergunta" className="flex flex-wrap justify-center gap-2">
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
