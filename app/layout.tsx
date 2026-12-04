import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: "EasyBoardGame",
  description: "Tire dúvidas de regras de board games com o manual oficial.",
};

export const viewport: Viewport = {
  themeColor: "#181d27", // = --background (browser bar on phones)
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // allows env(safe-area-inset-*) on iPhone
};

/** Each page renders its own header: the catalog uses SiteHeader; the chat, a full-screen header. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`dark ${inter.variable}`}>
      {/* Column layout: the SiteFooter (mt-auto) stays at the bottom on short pages. */}
      <body className="flex min-h-dvh flex-col">{children}</body>
    </html>
  );
}
