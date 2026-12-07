import { describe, expect, it } from "vitest";
import { POSTHOG_EU_HOST, posthogSettings } from "@/lib/analytics/posthog";

// Phase M: PostHog in its most private mode. No cookie or storage in the browser (cookieless,
// counted by the server), no session recording, no autocapture (it would send the text of what
// was clicked), no surveys or extra scripts. Without the public key, nothing is set up.
describe("posthogSettings", () => {
  it("sem chave pública → null (o site funciona sem analytics)", () => {
    expect(posthogSettings({})).toBeNull();
    expect(posthogSettings({ NEXT_PUBLIC_POSTHOG_KEY: "  " })).toBeNull();
  });

  it("com a chave: região EU por padrão e modo mais privado", () => {
    const s = posthogSettings({ NEXT_PUBLIC_POSTHOG_KEY: "phc_publica_de_teste" });
    expect(s).toEqual({
      key: "phc_publica_de_teste",
      config: {
        api_host: POSTHOG_EU_HOST,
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
    });
    expect(POSTHOG_EU_HOST).toBe("https://eu.i.posthog.com");
  });

  it("NEXT_PUBLIC_POSTHOG_HOST troca o host (ex.: proxy próprio)", () => {
    const s = posthogSettings({
      NEXT_PUBLIC_POSTHOG_KEY: "phc_x",
      NEXT_PUBLIC_POSTHOG_HOST: "https://ph.exemplo.dev",
    });
    expect(s?.config.api_host).toBe("https://ph.exemplo.dev");
  });

  it("host que não é https é recusado (cai no EU)", () => {
    const s = posthogSettings({ NEXT_PUBLIC_POSTHOG_KEY: "phc_x", NEXT_PUBLIC_POSTHOG_HOST: "http://inseguro.dev" });
    expect(s?.config.api_host).toBe(POSTHOG_EU_HOST);
  });
});
