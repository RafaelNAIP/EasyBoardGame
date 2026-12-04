import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/** Locale-aware Link and hooks: href="/tutorial" becomes /pt-BR/tutorial or /en/tutorial. */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
