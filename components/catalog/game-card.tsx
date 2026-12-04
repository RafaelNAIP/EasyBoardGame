import { BookOpen, Clock, Users } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { GameMeta } from "@/lib/core/types";

type PlayersT = ReturnType<typeof useTranslations<"catalog.players">>;

/** "2–4 players", "2 players", "3+ players", "up to 4 players" (in the site language) or nothing. */
function formatPlayers(t: PlayersT, min?: number, max?: number): string | null {
  if (min && max) return min === max ? t("exact", { count: min }) : t("range", { min, max });
  if (min) return t("atLeast", { min });
  if (max) return t("upTo", { max });
  return null;
}

/** Language name in the site language ("pt-BR" → "português (Brasil)"); invalid code → the code itself. */
function languageName(code: string, siteLocale: string): string {
  try {
    return new Intl.DisplayNames([siteLocale], { type: "language" }).of(code) ?? code;
  } catch {
    return code;
  }
}

export function GameCard({ game }: { game: GameMeta }) {
  const t = useTranslations("catalog.players");
  const tCatalog = useTranslations("catalog");
  const locale = useLocale();
  const format = useFormatter();
  const players = formatPlayers(t, game.minPlayers, game.maxPlayers);
  return (
    <Link
      href={`/jogo/${game.id}`}
      className="group flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-5 text-card-foreground outline-none transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/60"
    >
      <h2 className="text-lg font-semibold leading-snug break-words group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
        {game.name}
      </h2>
      {game.description && <p className="text-sm text-muted-foreground">{game.description}</p>}
      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm text-card-foreground">
        <span className="flex items-center gap-1.5">
          <BookOpen aria-hidden className="size-4 text-accent" />
          <span>{tCatalog("manualLanguage", { language: languageName(game.language, locale) })}</span>
        </span>
        {players && (
          <span className="flex items-center gap-1.5">
            <Users aria-hidden className="size-4 text-accent" />
            <span>{players}</span>
          </span>
        )}
        {game.playTimeMinutes && (
          <span className="flex items-center gap-1.5">
            <Clock aria-hidden className="size-4 text-accent" />
            <span>{format.number(game.playTimeMinutes, { style: "unit", unit: "minute" })}</span>
          </span>
        )}
      </div>
    </Link>
  );
}
