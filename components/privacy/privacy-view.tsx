import { useId, type ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { REPO_URL } from "@/lib/ui/site";

/** One titled section, exposed as a named region (heading = its accessible name). */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="space-y-2">
      <h2 id={id} className="text-lg font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** /privacidade screen (Phase M; account section in C6): what leaves the browser and where it goes. */
export function PrivacyView() {
  const t = useTranslations("privacy");
  return (
    <main className="mx-auto w-full max-w-3xl space-y-8 px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>
      <Section title={t("keyTitle")}>
        <p>{t("key")}</p>
      </Section>
      <Section title={t("questionsTitle")}>
        <p>{t("questions")}</p>
        <p>{t("search")}</p>
        <p>{t("free")}</p>
        <p>{t("freeCookie")}</p>
        <p>{t("freeInvite")}</p>
      </Section>
      <Section title={t("accountTitle")}>
        <p>{t("account")}</p>
        <Link
          href="/conta"
          className="inline-flex min-h-11 items-center font-medium text-accent underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          {t("accountLink")}
        </Link>
      </Section>
      <Section title={t("metricsTitle")}>
        <p>{t("metrics")}</p>
        <p className="text-sm text-muted-foreground">{t("hosting")}</p>
      </Section>
      <Section title={t("contactTitle")}>
        <a
          href={`${REPO_URL}/issues`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center gap-1 font-medium text-accent underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
        >
          {t("contact")}
          <ExternalLink aria-hidden className="size-3.5" />
        </a>
      </Section>
    </main>
  );
}
