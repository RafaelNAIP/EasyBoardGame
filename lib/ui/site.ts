/** The project's public repository (open source). Used in the tutorial and in the footer. */
export const REPO_URL = "https://github.com/RafaelNAIP/EasyBoardGame";

/** Donation page for the footer's "Apoie o projeto". Undefined = the link is hidden. */
export const DONATE_URL: string | undefined = undefined;

/**
 * The site's absolute address, for the share image's URL (V4). On Vercel it is the production
 * domain (VERCEL_PROJECT_PRODUCTION_URL, no protocol); anywhere else, or if the value is not a
 * domain, none (Next then uses its own default).
 */
export function siteUrl(env: Readonly<Record<string, string | undefined>>): URL | undefined {
  const host = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (!host || !/^[a-z0-9.-]+(:\d+)?$/i.test(host)) return undefined;
  return new URL(`https://${host}`);
}

/** Size of the share image (Open Graph), the usual 1.91:1 card. */
export const OG_SIZE = { width: 1200, height: 630 } as const;
