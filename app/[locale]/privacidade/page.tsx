import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled } from "@/lib/env";
import { SiteFooter } from "@/components/brand/site-footer";
import { PrivacyView } from "@/components/privacy/privacy-view";
import { DONATE_URL } from "@/lib/ui/site";
import type { Locale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "privacy" });
  return { title: `${t("title")} · EasyBoardGame`, description: t("intro") };
}

export default async function PrivacyPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(locale);
  return (
    <>
      <SiteHeader showAccount={isLoginEnabled()} />
      <PrivacyView />
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
