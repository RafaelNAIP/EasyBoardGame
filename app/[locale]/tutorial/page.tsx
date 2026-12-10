import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled } from "@/lib/env";
import { SiteFooter } from "@/components/brand/site-footer";
import { DONATE_URL } from "@/lib/ui/site";
import { TutorialView } from "@/components/tutorial/tutorial-view";
import { loadTutorialPrompt } from "@/lib/server/tutorial-prompt";
import type { Locale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "metadata" });
  return { title: t("tutorialTitle"), description: t("tutorialDescription") };
}

export default async function TutorialPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(locale);
  const prompt = await loadTutorialPrompt(locale);
  return (
    <>
      <SiteHeader showAccount={isLoginEnabled()} />
      <TutorialView prompt={prompt} />
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
