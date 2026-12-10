import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { routing } from "@/i18n/routing";
import { AnalyticsInit } from "@/components/analytics/analytics-init";
import { OG_SIZE, siteUrl } from "@/lib/ui/site";
import "../globals.css";

const nunito = Nunito({ subsets: ["latin"], variable: "--font-nunito", display: "swap" });

type Props = { children: ReactNode; params: Promise<{ locale: string }> };

/**
 * Every page is rendered per request (Phase 8, D1): the strict CSP carries a new nonce on each
 * request (middleware.ts) and Next can only stamp it on its <script> tags while rendering, never
 * on a page generated at build time. An unknown language still gives 404 (hasLocale below).
 */
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Omit<Props, "children">): Promise<Metadata> {
  const { locale } = await params;
  const lang = hasLocale(routing.locales, locale) ? locale : routing.defaultLocale;
  const t = await getTranslations({ locale: lang, namespace: "metadata" });
  const tOg = await getTranslations({ locale: lang, namespace: "og" });
  // V4: icon and share image are routes under /<locale>/ (see app/[locale]/icon and friends),
  // so the links live here, with the share image's text in the page's language.
  const image = { url: `/${lang}/opengraph-image`, ...OG_SIZE, alt: tOg("alt") };
  return {
    metadataBase: siteUrl(process.env),
    title: "EasyBoardGame",
    description: t("siteDescription"),
    icons: {
      icon: [{ url: `/${lang}/icon`, type: "image/png", sizes: "32x32" }],
      apple: [{ url: `/${lang}/apple-icon`, type: "image/png", sizes: "180x180" }],
    },
    openGraph: { siteName: "EasyBoardGame", type: "website", images: [image] },
    twitter: { card: "summary_large_image", images: [image] },
  };
}

export const viewport: Viewport = {
  themeColor: "#1c140f", // = --background (browser bar on phones)
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // allows env(safe-area-inset-*) on iPhone
};

/** Each page renders its own header: the catalog uses SiteHeader; the chat, a full-screen header. */
export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);

  return (
    <html lang={locale} className={`dark ${nunito.variable}`}>
      {/* Column layout: the SiteFooter (mt-auto) stays at the bottom on short pages. */}
      <body className="flex min-h-dvh flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
        <AnalyticsInit />
      </body>
    </html>
  );
}
