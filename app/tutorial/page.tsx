import type { Metadata } from "next";
import { SiteHeader } from "@/components/brand/site-header";
import { TutorialView } from "@/components/tutorial/tutorial-view";
import { loadTutorialPrompt } from "@/lib/server/tutorial-prompt";

// The prompt is read from docs/PROMPT-CLEAN-MD.md at build time: the page is static.
export const dynamic = "force-static";

export const metadata: Metadata = {
  title: "Adicionar um jogo · EasyBoardGame",
  description: "Passo a passo para preparar o manual de um jogo e mandar para o EasyBoardGame.",
};

export default async function TutorialPage() {
  const prompt = await loadTutorialPrompt();
  return (
    <>
      <SiteHeader />
      <TutorialView prompt={prompt} />
    </>
  );
}
