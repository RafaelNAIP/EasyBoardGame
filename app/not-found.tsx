"use client";

import NextError from "next/error";

/** 404 outside any language (the middleware sends every page to /pt-BR or /en, so it's rare). */
export default function GlobalNotFound() {
  return (
    <html lang="en">
      <body>
        <NextError statusCode={404} />
      </body>
    </html>
  );
}
