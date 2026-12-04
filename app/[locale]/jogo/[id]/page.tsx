import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChatScreen } from "@/components/chat/chat-screen";
import { getGame, listGames } from "@/lib/core/catalog";
import { getContainer } from "@/lib/server/container";
import type { Locale } from "@/i18n/routing";

// One static page per game and language, generated at build time; an id outside the catalog → 404.
export const dynamicParams = false;

export async function generateStaticParams() {
  const games = await listGames(getContainer().store);
  return games.map((g) => ({ id: g.id }));
}

type Params = { params: Promise<{ locale: Locale; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, id } = await params;
  const game = await getGame(getContainer().store, id);
  const t = await getTranslations({ locale, namespace: "brand" });
  return game ? { title: t("pageTitle", { name: game.name }) } : {};
}

export default async function GamePage({ params }: Params) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const game = await getGame(getContainer().store, id);
  if (!game) notFound();

  // Only what's needed goes down to the client; the gameId goes in the body of each POST /api/chat.
  const { publisher, license } = game;
  return (
    <ChatScreen
      game={{ id: game.id, name: game.name, manualVersion: game.manualVersion, publisher, license }}
    />
  );
}
