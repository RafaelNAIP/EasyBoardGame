import { useTranslations } from "next-intl";

/**
 * Phase G4: shown above the catalog when a /convite/<code> link failed. One text for every cause
 * (wrong, expired, off, free test off, database down): it never says which, so the link cannot be
 * used to learn which codes exist.
 */
export function InviteNotice() {
  const t = useTranslations("catalog.inviteNotice");
  return (
    <div role="status" className="mb-6 max-w-2xl rounded-2xl bg-card p-4 text-card-foreground shadow-piece">
      <p className="text-base font-extrabold">{t("title")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{t("body")}</p>
    </div>
  );
}
