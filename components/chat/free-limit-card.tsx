"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import type { FreeCardKind } from "@/lib/ui/free-balance";

/** The free test renews at São Paulo's midnight, so the date it comes back is read in that zone. */
const RENEW_ZONE = "America/Sao_Paulo";

export interface FreeLimitCardProps {
  kind: FreeCardKind;
  /** Questions per day, for "tomorrow you get N more". */
  limit: number;
  /** ISO instant the block lifts, when the server gave one (month blocks show it as a date). */
  resetsAt?: string;
  onUseKey: () => void;
}

/**
 * Phase G3: takes the question field's place when the free test says no. Says which limit it was
 * (the person's own tokens, or a shared one) and when it lifts, and offers the person's own key.
 */
export function FreeLimitCard({ kind, limit, resetsAt, onUseKey }: FreeLimitCardProps) {
  const t = useTranslations("chat.free.card");
  const format = useFormatter();
  const titleId = useId();
  const date = resetsAt ? format.dateTime(new Date(resetsAt), { day: "numeric", month: "long", timeZone: RENEW_ZONE }) : null;
  const body =
    kind === "group" || kind === "siteMonth"
      ? date
        ? t(`${kind}.body`, { date })
        : t(`${kind}.bodyNoDate`)
      : kind === "person"
        ? t("person.body", { limit })
        : t(`${kind}.body`);
  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-2xl bg-card p-4 text-card-foreground shadow-piece">
      <div>
        <h2 id={titleId} className="text-base font-extrabold">
          {t(`${kind}.title`)}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{body}</p>
      </div>
      <Button type="button" onClick={onUseKey} className="min-h-11 w-full">
        {t("action")}
      </Button>
    </section>
  );
}
