import type { PostHogConfig } from "posthog-js";
import type { AnalyticsClient } from "./events";

/** PostHog Cloud EU (decided 2026-12-07): data stays in the EU, under the GDPR. */
export const POSTHOG_EU_HOST = "https://eu.i.posthog.com";

interface PublicEnv {
  NEXT_PUBLIC_POSTHOG_KEY?: string;
  NEXT_PUBLIC_POSTHOG_HOST?: string;
}

/**
 * PostHog settings in its most private mode (Phase M), or null without the public key (then the
 * site sends nothing). No cookie or browser storage (cookieless: the server counts unique visitors
 * with a daily salted hash), no person profiles, no session recording, no autocapture (it would
 * send the text of what was clicked), no surveys, flags or extra scripts.
 */
export function posthogSettings(env: PublicEnv): { key: string; config: Partial<PostHogConfig> } | null {
  const key = env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key) return null;
  const host = env.NEXT_PUBLIC_POSTHOG_HOST?.trim();
  return {
    key,
    config: {
      api_host: host?.startsWith("https://") ? host : POSTHOG_EU_HOST,
      cookieless_mode: "always",
      persistence: "memory",
      person_profiles: "never",
      autocapture: false,
      capture_pageview: "history_change",
      capture_pageleave: false,
      capture_exceptions: false,
      disable_session_recording: true,
      disable_surveys: true,
      disable_external_dependency_loading: true,
      advanced_disable_flags: true,
    },
  };
}

let loading: Promise<{ capture: AnalyticsClient["capture"] } | null> | undefined;

/**
 * The browser's analytics client, or null (no key, or on the server). The SDK is only downloaded
 * when there is a key; events captured while it loads wait for it.
 */
export function analyticsClient(): AnalyticsClient | null {
  if (typeof window === "undefined") return null;
  // Literal references: Next only inlines NEXT_PUBLIC_* written out in full.
  const settings = posthogSettings({
    NEXT_PUBLIC_POSTHOG_KEY: process.env.NEXT_PUBLIC_POSTHOG_KEY,
    NEXT_PUBLIC_POSTHOG_HOST: process.env.NEXT_PUBLIC_POSTHOG_HOST,
  });
  if (!settings) return null;
  loading ??= import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(settings.key, settings.config);
      return { capture: (event: string, props: Record<string, unknown>) => void posthog.capture(event, props) };
    })
    .catch(() => null);
  const ready = loading;
  return { capture: (event, props) => void ready.then((ph) => ph?.capture(event, props)) };
}
