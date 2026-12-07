"use client";

import { useEffect } from "react";
import { analyticsClient } from "@/lib/analytics/posthog";

/**
 * Starts PostHog once per visit so page views are counted on every page (Phase M).
 * Renders nothing; without NEXT_PUBLIC_POSTHOG_KEY it does nothing.
 */
export function AnalyticsInit() {
  useEffect(() => {
    analyticsClient();
  }, []);
  return null;
}
