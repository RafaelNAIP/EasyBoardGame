import Link from "next/link";
import { Clock, Users } from "lucide-react";
import type { GameMeta } from "@/lib/core/types";

/** "2–4 jogadores", "2 jogadores", "3+ jogadores", "até 4 jogadores" or nothing. */
function formatPlayers(min?: number, max?: number): string | null {
  const plural = (n: number) => (n === 1 ? "jogador" : "jogadores");
  if (min && max) return min === max ? `${min} ${plural(min)}` : `${min}–${max} jogadores`;
  if (min) return `${min}+ jogadores`;
  if (max) return `até ${max} ${plural(max)}`;
  return null;
}

export function GameCard({ game }: { game: GameMeta }) {
  const players = formatPlayers(game.minPlayers, game.maxPlayers);
  return (
    <Link
      href={`/jogo/${game.id}`}
      className="group flex h-full flex-col gap-3 rounded-xl border border-border bg-card p-5 text-card-foreground outline-none transition-colors hover:border-primary focus-visible:ring-[3px] focus-visible:ring-ring/60"
    >
      <h2 className="text-lg font-semibold leading-snug break-words group-hover:underline group-hover:decoration-accent group-hover:underline-offset-4">
        {game.name}
      </h2>
      {game.description && <p className="text-sm text-muted-foreground">{game.description}</p>}
      {(players || game.playTimeMinutes) && (
        <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-sm text-card-foreground">
          {players && (
            <span className="flex items-center gap-1.5">
              <Users aria-hidden className="size-4 text-accent" />
              <span>{players}</span>
            </span>
          )}
          {game.playTimeMinutes && (
            <span className="flex items-center gap-1.5">
              <Clock aria-hidden className="size-4 text-accent" />
              <span>{game.playTimeMinutes} min</span>
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
