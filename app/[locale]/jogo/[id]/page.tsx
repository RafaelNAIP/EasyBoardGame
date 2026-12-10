import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { ChatScreen } from "@/components/chat/chat-screen";
import { getGame } from "@/lib/core/catalog";
import { getStore } from "@/lib/server/container";
import type { Locale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: Locale; id: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale, id } = await params;
  const game = await getGame(getStore(), id);
  const t = await getTranslations({ locale, namespace: "brand" });
  return game ? { title: t("pageTitle", { name: game.name }) } : {};
}

export default async function GamePage({ params }: Params) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  const game = await getGame(getStore(), id);
  // Rendered per request (CSP nonce, see the locale layout): an id outside the catalog → 404.
  if (!game) notFound();

  // Only what's needed goes down to the client; the gameId goes in the body of each POST /api/chat.
  const { publisher, license } = game;
  return (
    <ChatScreen
      game={{ id: game.id, name: game.name, manualVersion: game.manualVersion, publisher, license, coverColors: game.coverColors }}
    />
  );
}
