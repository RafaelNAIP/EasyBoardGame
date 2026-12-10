import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { AccountView } from "@/components/account/account-view";
import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled } from "@/lib/env";
import { DONATE_URL } from "@/lib/ui/site";
import type { Locale } from "@/i18n/routing";

type Params = { params: Promise<{ locale: Locale }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "accountPage" });
  // A personal page: search engines have nothing to index here.
  return { title: t("metaTitle"), robots: { index: false, follow: false } };
}

/** Phase C6 · /conta: what we keep, "Sair" and "Excluir minha conta". Loads in the browser. */
export default async function AccountPage({ params }: Params) {
  const { locale } = await params;
  setRequestLocale(locale);
  const loginEnabled = isLoginEnabled();
  return (
    <>
      <SiteHeader showAccount={loginEnabled} />
      <AccountView loginEnabled={loginEnabled} />
      <SiteFooter donateUrl={DONATE_URL} />
    </>
  );
}
