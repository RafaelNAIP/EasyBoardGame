import { useTranslations } from "next-intl";
import { SiteHeader } from "@/components/brand/site-header";
import { isLoginEnabled } from "@/lib/env";
import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations("notFound");
  return (
    <>
      <SiteHeader showAccount={isLoginEnabled()} />
      <main className="mx-auto w-full max-w-5xl px-4 pt-12 md:px-6">
        <EmptyState
          title={t("title")}
          description={t("description")}
          action={
            <Button asChild>
              <Link href="/">{t("back")}</Link>
            </Button>
          }
        />
      </main>
    </>
  );
}
