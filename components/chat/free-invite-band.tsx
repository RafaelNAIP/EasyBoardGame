"use client";

import { useTranslations } from "next-intl";

export interface FreeInviteBandProps {
  /** The shop or community that offered the access (only given when it agreed to be named). */
  name: string;
}

/**
 * Phase G4: a quiet line above the free tokens saying who offered the access. The name comes from a
 * shop's own text, so it can be long: it breaks anywhere (even without spaces) and stops at two lines.
 */
export function FreeInviteBand({ name }: FreeInviteBandProps) {
  const t = useTranslations("chat.free");
  return <p className="mb-1.5 line-clamp-2 min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]">{t("inviteBand", { name })}</p>;
}
