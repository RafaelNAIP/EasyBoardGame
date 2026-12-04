import type { ReactNode } from "react";
import { ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { CopyButton } from "@/components/ui/copy-button";
import { REPO_URL } from "@/lib/ui/site";
import { TutorialStep } from "./tutorial-step";

export interface TutorialViewProps {
  /** Prompt text (on the page, it comes from docs/PROMPT-CLEAN-MD.md, or .en.md in English). */
  prompt: string;
}

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-background px-1.5 py-0.5 font-mono text-[0.85em]">{children}</code>;
}

/** Rich-text tags used by the tutorial messages (<code>…</code>, <repo>…</repo>). */
const rich = {
  code: (chunks: ReactNode) => <Code>{chunks}</Code>,
  repo: (chunks: ReactNode) => (
    <a
      href={REPO_URL}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 font-medium text-accent underline underline-offset-4 outline-none focus-visible:ring-[3px] focus-visible:ring-ring/60"
    >
      {chunks}
      <ExternalLink aria-hidden className="size-3.5" />
    </a>
  ),
};

/** /tutorial screen: the step-by-step guide to adding a game to EasyBoardGame. */
export function TutorialView({ prompt }: TutorialViewProps) {
  const t = useTranslations("tutorial");
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-8 pb-[max(2rem,env(safe-area-inset-bottom))] md:px-6 md:pt-12">
      <div className="mb-8 space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("intro")}</p>
      </div>

      <ol aria-label={t("stepsLabel")} className="space-y-4">
        <TutorialStep number={1} title={t("step1.title")} check={t("step1.check")}>
          <p>{t("step1.p1")}</p>
          <p>{t("step1.p2")}</p>
        </TutorialStep>

        <TutorialStep number={2} title={t("step2.title")} check={t("step2.check")}>
          <p>{t("step2.p1")}</p>
          <section aria-label={t("step2.promptLabel")} className="space-y-2">
            <CopyButton text={prompt} label={t("step2.copyPrompt")} />
            <pre className="max-h-80 overflow-auto rounded-lg border border-border/60 bg-background p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">
              {prompt}
            </pre>
          </section>
        </TutorialStep>

        <TutorialStep number={3} title={t("step3.title")} check={t.rich("step3.check", rich)}>
          <p>{t.rich("step3.p1", rich)}</p>
        </TutorialStep>

        <TutorialStep number={4} title={t("step4.title")} check={t("step4.check")}>
          <p>{t.rich("step4.p1", rich)}</p>
        </TutorialStep>

        <TutorialStep number={5} title={t("step5.title")} check={t("step5.check")}>
          <p>{t.rich("step5.p1", rich)}</p>
          <p>{t.rich("step5.p2", rich)}</p>
        </TutorialStep>

        <TutorialStep number={6} title={t("step6.title")} check={t("step6.check")}>
          <p>{t.rich("step6.p1", rich)}</p>
        </TutorialStep>
      </ol>
    </main>
  );
}
