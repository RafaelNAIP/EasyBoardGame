import { ImageResponse } from "next/og";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { DiceMark } from "@/components/brand/dice-mark";
import { routing } from "@/i18n/routing";
import { IMAGE_COLORS as C } from "@/lib/ui/brand-colors";
import { citationLabel } from "@/lib/ui/citations";
import { OG_SIZE } from "@/lib/ui/site";

/**
 * V4 · share image (Open Graph), 1200×630 PNG, one per language (user's choice: version 2 with
 * the dice). The brand on the left; on the right, a rule card answering with the rulebook page,
 * which is what the site does.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = hasLocale(routing.locales, raw) ? raw : routing.defaultLocale;
  const t = await getTranslations({ locale, namespace: "og" });

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 56, padding: 72, background: C.background, color: C.foreground }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 24, width: 440 }}>
          <div style={{ display: "flex", width: 112, height: 112, alignItems: "center", justifyContent: "center", background: C.muted, borderRadius: 26 }}>
            <DiceMark size={88} color={C.primary} strokeWidth={2.4} />
          </div>
          <div style={{ display: "flex", fontSize: 64, fontWeight: 800, letterSpacing: -1 }}>
            <span>Easy</span>
            <span style={{ color: C.primary }}>BoardGame</span>
          </div>
          <div style={{ fontSize: 30, color: C["muted-foreground"], lineHeight: 1.3 }}>{t("tagline")}</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1, position: "relative", padding: "40px 40px 40px 52px", background: C.card, borderRadius: 32 }}>
          <div style={{ position: "absolute", left: 0, top: 28, bottom: 28, width: 12, background: C.primary, borderRadius: "0 12px 12px 0" }} />
          <div style={{ fontSize: 38, fontWeight: 800, lineHeight: 1.25 }}>{t("question")}</div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 14, fontSize: 30, lineHeight: 1.4 }}>
            <span>{t("answer")}</span>
            <span style={{ display: "flex", padding: "2px 16px", border: `2px solid ${C.accent}`, borderRadius: 999, color: C.accent, fontSize: 24 }}>
              {citationLabel(t("source"))}
            </span>
          </div>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
