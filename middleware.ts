import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

/** Redirects to /pt-BR or /en and sends the hreflang `link` header (Phase L). */
export default createMiddleware(routing);

export const config = {
  // Everything except the API, Next internals and files with an extension (favicon.ico, images…).
  matcher: "/((?!api|_next|_vercel|.*\..*).*)",
};
