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
  themeColor: "#181d27", // = --background (barra do navegador no celular)
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // permite usar env(safe-area-inset-*) no iPhone
};

/** Cada página monta o próprio cabeçalho: o catálogo usa o SiteHeader; o chat, um cabeçalho de tela cheia. */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={`dark ${inter.variable}`}>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
