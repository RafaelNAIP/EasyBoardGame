import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { getGame } from "@/lib/core/catalog";
import { getStore } from "@/lib/server/container";

/**
 * V4: checks that the game exists BEFORE the page's loading boundary (loading.tsx). Inside that
 * boundary the response is already streaming with status 200, so a notFound() from the page
 * would no longer give a real 404.
 */
export default async function GameLayout({ children, params }: { children: ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!(await getGame(getStore(), id))) notFound();
  return children;
}
