import { useTranslations } from "next-intl";
import { Dices } from "lucide-react";
import type { GameMeta } from "@/lib/core/types";
import { EmptyState } from "@/components/feedback/empty-state";
import { GameCard, type GameCardProps } from "./game-card";

export interface GameGridProps {
  games: GameMeta[];
  /** List name for screen readers; defaults to "Jogos disponíveis". */
  label?: string;
  titleAs?: GameCardProps["titleAs"];
  /** The star of each card (phase C5); absent: no stars. */
  favoriteOf?: (game: GameMeta) => GameCardProps["favorite"];
}

export function GameGrid({ games, label, titleAs, favoriteOf }: GameGridProps) {
  const t = useTranslations("catalog");
  if (games.length === 0) {
    return (
      <EmptyState icon={Dices} title={t("emptyTitle")} description={t("emptyDescription")} />
    );
  }
  return (
    <ul
      aria-label={label ?? t("listLabel")}
      className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-4"
    >
      {games.map((g) => (
        <li key={g.id}>
          <GameCard game={g} titleAs={titleAs} favorite={favoriteOf?.(g)} />
        </li>
      ))}
    </ul>
  );
}
