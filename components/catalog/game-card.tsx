import { BookOpen, Clock, Users } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { GameMeta } from "@/lib/core/types";

type PlayersT = ReturnType<typeof useTranslations<"catalog.players">>;

/** "2–4 players", "2 players", "3+ players", "up to 4 players" (in the site language) or nothing. */
function formatPlayers(t: PlayersT, min?: number, max?: number): string | null {
  if (min && max)
    return min === max ? t("exact", { count: min }) : t("range", { min, max });
  if (min) return t("atLeast", { min });
  if (max) return t("upTo", { max });
  return null;
}

/** Language name in the site language ("pt-BR" → "português (Brasil)"); invalid code → the code itself. */
function languageName(code: string, siteLocale: string): string {
  try {
    return (
      new Intl.DisplayNames([siteLocale], { type: "language" }).of(code) ?? code
    );
  } catch {
    return code;
  }
}

/**
 * Generated cover (Phase V): a gradient with the manual's colors, no third-party art and no icon.
 * Colors come validated as #rrggbb by GameMetaSchema; one color fades into the card's wood.
 */
function Cover({ colors }: { colors?: string[] }) {
  const style = colors?.length
    ? {
        backgroundImage: `linear-gradient(135deg, ${(colors.length === 1 ? [...colors, "var(--card)"] : colors).join(", ")})`,
      }
    : undefined;
  return (
    <div
      data-cover
      aria-hidden="true"
      style={style}
      className={`relative h-24 overflow-hidden rounded-lg ${style ? "" : "bg-gradient-to-br from-secondary to-card"}`}
    >
      {/* Soft light over the colors so the cover reads as a printed board, not a flat block. */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,rgb(255_255_255/0.25),transparent_55%)]" />
    </div>
  );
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
      className="group flex h-full flex-col gap-3 rounded-2xl bg-card p-3 pb-5 text-card-foreground shadow-piece outline-none transition-[transform,box-shadow] duration-200 hover:-translate-y-1 hover:-rotate-[0.5deg] hover:shadow-piece-raised focus-visible:ring-[3px] focus-visible:ring-ring/60"
    >
      <Cover colors={game.coverColors} />
      <div className="flex flex-1 flex-col gap-3 px-2">
        <h2 className="text-xl font-extrabold leading-snug break-words group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
          {game.name}
        </h2>
        {game.description && (
          <p className="text-sm text-muted-foreground">{game.description}</p>
        )}
        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm text-card-foreground">
          <span className="flex items-center gap-1.5">
            <BookOpen aria-hidden className="size-4 text-accent" />
            <span>
              {tCatalog("manualLanguage", {
                language: languageName(game.language, locale),
              })}
            </span>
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
              <span>
                {format.number(game.playTimeMinutes, {
                  style: "unit",
                  unit: "minute",
                })}
              </span>
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
