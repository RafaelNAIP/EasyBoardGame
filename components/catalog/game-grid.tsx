import type { GameMeta } from "@/lib/core/types";
import { EmptyState } from "@/components/feedback/empty-state";
import { GameCard } from "./game-card";

export function GameGrid({ games }: { games: GameMeta[] }) {
  if (games.length === 0) {
    return (
      <EmptyState
        title="Nenhum jogo no catálogo ainda"
        description="Os manuais aparecem aqui assim que forem adicionados."
      />
    );
  }
  return (
    <ul aria-label="Jogos disponíveis" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {games.map((g) => (
        <li key={g.id}>
          <GameCard game={g} />
        </li>
      ))}
    </ul>
  );
}
