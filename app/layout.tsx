import type { ReactNode } from "react";

/**
 * The real root layout is app/[locale]/layout.tsx (it knows the language for <html lang>).
 * This one only passes through; it exists because app/not-found.tsx sits outside [locale].
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
