"use client";

import { useTranslations } from "next-intl";

/** Past this many questions a day (an invite gives 15) the five tokens would mislead: one token and the number. */
const MAX_TOKENS = 5;

export interface FreeTokensProps {
  /** Questions per day this person gets. */
  limit: number;
  /** Questions still left today. */
  left: number;
}

/**
 * Phase G3 "Fichas na mesa": one round token per free question of the day, filled while it is
 * left and outlined once spent, with the count in words beside them. The tokens are decoration
 * (aria-hidden); the text carries the information and is announced politely when it changes.
 */
export function FreeTokens({ limit, left }: FreeTokensProps) {
  const t = useTranslations("chat.free");
  const count = Math.max(0, Math.min(left, limit));
  const many = limit > MAX_TOKENS;
  const states = many ? [count > 0] : Array.from({ length: limit }, (_, i) => i < count);
  return (
    <div className="mb-2 flex items-center gap-3">
      <div aria-hidden="true" className="flex gap-1.5">
        {states.map((full, i) => (
          <span
            key={i}
            data-token={full ? "full" : "empty"}
            className={`size-5 rounded-full border-2 transition-colors duration-300 motion-reduce:transition-none ${
              full ? "border-primary bg-primary" : "border-border bg-transparent"
            }`}
          />
        ))}
      </div>
      <p role="status" className="text-sm font-bold text-muted-foreground">
        {t("tokens", { count })}
      </p>
    </div>
  );
}
