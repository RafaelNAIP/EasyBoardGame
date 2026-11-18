import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChatScreen } from "@/components/chat/chat-screen";
import { getGame, listGames } from "@/lib/core/catalog";
import { getContainer } from "@/lib/server/container";

// Uma página estática por jogo, gerada no build; id fora do catálogo → 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  const games = await listGames(getContainer().store);
  return games.map((g) => ({ id: g.id }));
}

type Params = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const game = await getGame(getContainer().store, id);
  return { title: game ? `${game.name} · EasyBoardGame` : "EasyBoardGame" };
}

export default async function GamePage({ params }: Params) {
  const { id } = await params;
  const game = await getGame(getContainer().store, id);
  if (!game) notFound();

  // Só o necessário desce para o client; o gameId vai no body de cada POST /api/chat.
  return <ChatScreen game={{ id: game.id, name: game.name, manualVersion: game.manualVersion }} />;
}
